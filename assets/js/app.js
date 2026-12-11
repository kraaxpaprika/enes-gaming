/* ==================================================================
   Shared helpers: player guard, header, mascot, sounds, confetti.
   ================================================================== */
(function () {
  var CFG = window.GAME_CONFIG || {};
  var PLAYER_KEY = "eg_player";

  /* ---------- who is playing ---------- */
  var Players = {
    list: function () {
      var l = CFG.players;
      if (!l || !l.length) l = [{ id: "player", name: CFG.playerName || "Player", emoji: "🎮" }];
      return l;
    },
    byId: function (id) {
      var found = null;
      Players.list().forEach(function (p) { if (p.id === id) found = p; });
      return found;
    },
    /* the player chosen on this device, or null */
    current: function () {
      var id = "";
      try { id = localStorage.getItem(PLAYER_KEY) || ""; } catch (e) { id = ""; }
      return Players.byId(id);
    },
    currentId: function () { var p = Players.current(); return p ? p.id : ""; },
    select: function (id) {
      if (!Players.byId(id)) return false;
      try { localStorage.setItem(PLAYER_KEY, id); } catch (e) { /* blocked */ }
      if (window.EGStats) EGStats.usePlayer(id);
      return true;
    },
    clear: function () { try { localStorage.removeItem(PLAYER_KEY); } catch (e) {} }
  };

  /* ---------- player guard (no password, anyone can play) ---------- */
  var Auth = {
    logout: function () {
      Players.clear();
      location.href = "index.html";
    },
    guard: function () {
      if (!Players.current()) { location.replace("index.html"); return; }
      if (window.EGStats) EGStats.usePlayer(Players.currentId());
    }
  };

  /* ---------- sound (generated, no audio files) ---------- */
  var actx = null;
  function tone(freq, start, dur, type) {
    if (!actx) return;
    var osc = actx.createOscillator(), gain = actx.createGain();
    osc.type = type || "sine";
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.001, actx.currentTime + start);
    gain.gain.exponentialRampToValueAtTime(0.25, actx.currentTime + start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, actx.currentTime + start + dur);
    osc.connect(gain).connect(actx.destination);
    osc.start(actx.currentTime + start);
    osc.stop(actx.currentTime + start + dur + 0.02);
  }

  var Sound = {
    init: function () {
      if (actx) { if (actx.state === "suspended") actx.resume(); return; }
      var AC = window.AudioContext || window.webkitAudioContext;
      if (AC) actx = new AC();
    },
    good: function () { Sound.init(); tone(660, 0, 0.12); tone(880, 0.1, 0.18); },
    bad: function () { Sound.init(); tone(220, 0, 0.22, "square"); },
    win: function () { Sound.init(); [523, 659, 784, 1047].forEach(function (f, i) { tone(f, i * 0.11, 0.22); }); }
  };

  /* ---------- speech ----------
     Default language is Turkish. Pass "en-US" only where the game is
     teaching English (Word Safari, country / capital names).        */
  var DEFAULT_LANG = "tr-TR";
  var voicesReady = false;

  function loadVoices() {
    if (!("speechSynthesis" in window)) return [];
    var v = speechSynthesis.getVoices() || [];
    if (v.length) voicesReady = true;
    return v;
  }

  if ("speechSynthesis" in window) {
    loadVoices();
    if (typeof speechSynthesis.onvoiceschanged !== "undefined") {
      speechSynthesis.addEventListener("voiceschanged", loadVoices);
    }
  }

  /* İyi bilinen Türkiye Türkçesi sesleri — önce bunlar denenir.
     (Windows: Tolga/Emel, Chrome: Google Türkçe, Apple: Yelda/Cem) */
  var TR_PREFERRED = ["google türkçe", "google turkce", "tolga", "emel", "yelda", "cem",
                      "filiz", "seda", "aylin", "türkçe", "turkish"];

  function normLang(v) { return ((v && v.lang) || "").toLowerCase().replace("_", "-"); }

  /* Bir ses gerçekten Türkiye Türkçesi mi?
     Sadece dil etiketi "tr" olanları kabul ediyoruz; İngilizce bir sesin
     Türkçe metni okuması (İngiliz aksanlı Türkçe) böylece engelleniyor. */
  function isTurkish(v) {
    var l = normLang(v);
    return l === "tr" || l.indexOf("tr-") === 0;
  }

  function scoreTurkish(v) {
    var s = 0;
    if (normLang(v) === "tr-tr") s += 100;          // tam Türkiye Türkçesi
    var name = (v.name || "").toLowerCase();
    for (var i = 0; i < TR_PREFERRED.length; i++) {
      if (name.indexOf(TR_PREFERRED[i]) !== -1) { s += 50 - i; break; }
    }
    if (v.localService) s += 5;                     // cihazdaki ses daha hızlı başlar
    if (v.default) s += 2;
    return s;
  }

  /* Dil etiketine uyan en iyi ses. Türkçe için SADECE Türkçe sesler
     döner; yoksa null döner ve hiç konuşmayız (yanlış aksanla okumayız). */
  function pickVoice(lang) {
    var voices = loadVoices();
    if (!voices.length) return null;
    var tag = (lang || DEFAULT_LANG).toLowerCase();

    if (tag.indexOf("tr") === 0) {
      var trVoices = voices.filter(isTurkish);
      if (!trVoices.length) return null;
      trVoices.sort(function (a, b) { return scoreTurkish(b) - scoreTurkish(a); });
      return trVoices[0];
    }

    var base = tag.split("-")[0];
    var exact = null, sameLang = null;
    voices.forEach(function (v) {
      var vl = normLang(v);
      if (!exact && vl === tag) exact = v;
      if (!sameLang && vl.split("-")[0] === base) sameLang = v;
    });
    return exact || sameLang;
  }

  /* Türkçe ses hiç yoksa bir kez, kibarca haber ver. */
  var warnedNoTr = false;
  function warnNoTurkishVoice() {
    if (warnedNoTr) return;
    warnedNoTr = true;
    try { console.warn("Bu cihazda Türkçe konuşma sesi yüklü değil; seslendirme kapatıldı."); } catch (e) {}
    var bar = document.createElement("div");
    bar.setAttribute("role", "status");
    bar.style.cssText = "position:fixed;left:10px;right:10px;bottom:10px;z-index:9999;" +
      "background:#ffd23f;border:3px solid #111;box-shadow:4px 4px 0 #111;padding:10px 12px;" +
      "font:700 13px 'Space Grotesk',system-ui,sans-serif;color:#111;cursor:pointer";
    bar.textContent = "🔇 Bu cihazda Türkçe konuşma sesi yok, bu yüzden sesli okuma kapalı. " +
      "Windows: Ayarlar → Saat ve Dil → Konuşma → Ses ekle → Türkçe. (Kapatmak için dokun)";
    bar.addEventListener("click", function () { bar.remove(); });
    (document.body || document.documentElement).appendChild(bar);
    setTimeout(function () { if (bar.parentNode) bar.remove(); }, 12000);
  }

  /* ---------- hazır Türkçe ses dosyaları ----------
     assets/audio/tr/ içindeki kayıtlar gerçek bir Türkiye Türkçesi sesiyle
     (Microsoft Emel / Ahmet) üretildi. Cihazda Türkçe ses yüklü olmasa bile
     oyunlar doğru aksanla konuşur. Yeni kayıt üretmek için:
     tools/make_tr_audio.py                                                */
  var CLIP_DIR = "assets/audio/tr/";
  var clips = null;          // { "anahtar": "dosya.mp3" }
  var clipsPromise = null;
  var player = { audio: null, queue: [], token: 0, sources: [] };

  function trKey(text) {
    return String(text).replace(/İ/g, "i").replace(/I/g, "ı")
      .toLowerCase().replace(/\s+/g, " ").trim();
  }

  /* "no-cache": tarayıcı her açılışta listenin değişip değişmediğini sorar
     (değişmediyse küçük bir 304 cevabı gelir). Eskiden "force-cache" idi ve
     yeni eklenen kayıtlar, eski liste önbellekte kaldığı için hiç çalmıyordu. */
  var clipsRefreshed = false;
  function loadClips(fresh) {
    if (clipsPromise && !fresh) return clipsPromise;
    clipsPromise = fetch(CLIP_DIR + "manifest.json", { cache: fresh ? "reload" : "no-cache" })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) { clips = (d && d.clips) || {}; return clips; })
      .catch(function () { clips = {}; return clips; });
    return clipsPromise;
  }
  if (typeof fetch === "function") loadClips();

  function stopClips() {
    player.token++;
    player.queue = [];
    if (player.audio) { try { player.audio.pause(); } catch (e) {} player.audio = null; }
    player.sources.forEach(function (s) { try { s.stop(); } catch (e) {} });
    player.sources = [];
  }

  /* Kayıtların başında/sonunda ~1,5 sn sessizlik var (TTS dolgusu).
     Sesi çözüp sessiz kısımları atlıyoruz: hem çabuk başlıyor hem de
     sayı parçaları ("bin · dokuz yüz · doksan sekiz") kesintisiz akıyor. */
  var bufCache = {};

  function clipCtx() {
    if (!actx) { var AC = window.AudioContext || window.webkitAudioContext; if (AC) actx = new AC(); }
    if (actx && actx.state === "suspended") actx.resume();
    return actx;
  }

  function trimmed(buffer) {
    var data = buffer.getChannelData(0);
    var peak = 0, i;
    for (i = 0; i < data.length; i += 16) { var a = Math.abs(data[i]); if (a > peak) peak = a; }
    var thr = Math.max(0.01, peak * 0.06);
    var first = 0, last = data.length - 1;
    for (i = 0; i < data.length; i += 8) { if (Math.abs(data[i]) > thr) { first = i; break; } }
    for (i = data.length - 1; i > first; i -= 8) { if (Math.abs(data[i]) > thr) { last = i; break; } }
    var pad = Math.round(buffer.sampleRate * 0.04);
    var start = Math.max(0, first - pad) / buffer.sampleRate;
    var end = Math.min(data.length - 1, last + pad) / buffer.sampleRate;
    return { buffer: buffer, start: start, dur: Math.max(0.12, end - start) };
  }

  function getClip(file) {
    if (bufCache[file]) return bufCache[file];
    var ctx = clipCtx();
    if (!ctx) return (bufCache[file] = Promise.reject());
    bufCache[file] = fetch(CLIP_DIR + file)
      .then(function (r) { if (!r.ok) throw 0; return r.arrayBuffer(); })
      .then(function (ab) {
        return new Promise(function (res, rej) {
          var p = ctx.decodeAudioData(ab, res, rej);
          if (p && p.then) p.then(res, rej);
        });
      })
      .then(trimmed);
    return bufCache[file];
  }

  /* basit yedek: Web Audio yoksa <audio> ile sırayla çal */
  function playClipsSimple(files, token) {
    var i = 0;
    function next() {
      if (token !== player.token || i >= files.length) { player.audio = null; return; }
      var a = new Audio(CLIP_DIR + files[i++]);
      player.audio = a;
      a.addEventListener("ended", next);
      a.addEventListener("error", next);
      a.play().catch(function () {});
    }
    next();
  }

  /* kayıtları sırayla çal (sayılar birkaç parçadan oluşabilir) */
  function playClips(files) {
    stopClips();
    var my = player.token;
    var ctx = clipCtx();
    if (!ctx) { playClipsSimple(files, my); return true; }

    Promise.all(files.map(getClip)).then(function (parts) {
      if (my !== player.token) return;
      var at = ctx.currentTime + 0.04;
      parts.forEach(function (p) {
        var src = ctx.createBufferSource();
        src.buffer = p.buffer;
        src.connect(ctx.destination);
        src.start(at, p.start, p.dur);
        player.sources.push(src);
        at += p.dur - 0.02;            // parçalar arasında minik bir bindirme
      });
    }).catch(function () { playClipsSimple(files, my); });
    return true;
  }

  /* "123" -> ["num:100","num:23"] : Türkçe sayı parçaları */
  function numberClips(text) {
    var t = String(text).trim();
    if (!/^\d{1,4}$/.test(t)) return null;
    var n = parseInt(t, 10);
    if (n > 1999) return null;
    var parts = [];
    if (n >= 1000) { parts.push(1000); n -= 1000; }
    if (n >= 100) { var h = Math.floor(n / 100); parts.push(h * 100); n -= h * 100; }
    if (n > 0 || !parts.length) parts.push(n);
    var files = [];
    for (var i = 0; i < parts.length; i++) {
      var f = clips["num:" + parts[i]];
      if (!f) return null;
      files.push(f);
    }
    return files;
  }

  /* bu metin için hazır kayıt var mı? */
  function clipsFor(text) {
    if (!clips) return null;
    var direct = clips[trKey(text)];
    if (direct) return [direct];
    return numberClips(text);
  }

  function say(text, lang, voice) {
    var u = new SpeechSynthesisUtterance(String(text));
    u.lang = voice ? voice.lang : lang;
    u.voice = voice || null;
    u.rate = 0.85;
    u.pitch = 1;
    speechSynthesis.cancel();
    speechSynthesis.speak(u);
  }

  function speak(text, lang) {
    if (!text) return;
    try {
      var useLang = (lang || DEFAULT_LANG);
      var turkish = useLang.toLowerCase().indexOf("tr") === 0;

      /* 1) Türkçe için önce hazır kayıt: her cihazda aynı Türk aksanı */
      if (turkish) {
        if (!clips && clipsPromise) {                 // liste henüz gelmediyse bekle
          clipsPromise.then(function () { speak(text, lang); });
          return;
        }
        var files = clipsFor(text);
        if (files) { if ("speechSynthesis" in window) speechSynthesis.cancel(); playClips(files); return; }
        /* listede yoksa: belki liste eski kaldı — bir kez tazeleyip tekrar dene */
        if (!clipsRefreshed && typeof fetch === "function") {
          clipsRefreshed = true;
          loadClips(true).then(function () { speak(text, lang); });
          return;
        }
      }

      if (!("speechSynthesis" in window)) { if (turkish) warnNoTurkishVoice(); return; }
      stopClips();

      /* 2) kayıt yoksa cihazdaki gerçek Türkçe ses */
      var v = pickVoice(useLang);
      if (v) { say(text, useLang, v); return; }

      /* Ses listesi bazı tarayıcılarda ilk çağrıdan sonra doluyor:
         kısa bir süre sonra bir daha dene. */
      if (!voicesReady) {
        setTimeout(function () {
          var late = pickVoice(useLang);
          if (late) say(text, useLang, late);
          else if (turkish) warnNoTurkishVoice();
        }, 400);
        return;
      }

      /* Türkçe ses yoksa sessiz kal — İngilizce sesle Türkçe okutmuyoruz. */
      if (turkish) { warnNoTurkishVoice(); return; }
      say(text, useLang, null);
    } catch (e) { /* ignore */ }
  }

  /* Hangi sesin kullanıldığını görmek için: EG.voiceInfo() */
  function voiceInfo() {
    var v = pickVoice(DEFAULT_LANG);
    return {
      clips: clips ? Object.keys(clips).length : "yükleniyor",
      turkishVoice: v ? v.name + " (" + v.lang + ")" : null,
      allTurkish: loadVoices().filter(isTurkish).map(function (x) { return x.name + " (" + x.lang + ")"; }),
      total: loadVoices().length
    };
  }

  /* ---------- best score shortcut (kept for compatibility) ---------- */
  var Scores = {
    get: function (game) { var g = window.EGStats && EGStats.all().games[game]; return g ? g.best : 0; }
  };

  /* ---------- utils ---------- */
  function shuffle(arr) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  function pickSome(arr, n, exclude) {
    return shuffle(arr.filter(function (x) { return x !== exclude; })).slice(0, n);
  }

  /* ---------- header ---------- */
  function buildTopbar(title, subtitle, backHref, opts) {
    var bar = document.querySelector(".topbar");
    if (!bar) return;
    opts = opts || {};
    var tr = !!opts.tr;                       // Turkish labels for the Turkish games
    var who = Players.current();

    var img = document.createElement("img");
    img.className = "avatar";
    img.src = CFG.avatar || CFG.mascot;
    img.alt = who ? who.name : (CFG.playerName || "Player");
    img.addEventListener("error", function () { img.src = CFG.mascot; img.style.objectPosition = "50% 20%"; });

    var h = document.createElement("h1");
    h.innerHTML = title + "<small>" + subtitle + "</small>";

    bar.innerHTML = "";
    bar.appendChild(img);
    bar.appendChild(h);

    if (who) {
      var chip = document.createElement("button");
      chip.className = "who-chip";
      chip.title = tr ? "Oyuncuyu değiştir" : "Change player";
      chip.innerHTML = '<span class="e">' + who.emoji + '</span><span class="n">' + who.name + '</span>';
      chip.addEventListener("click", function () { Players.clear(); location.href = "index.html"; });
      bar.appendChild(chip);
    }

    if (backHref) {
      var a = document.createElement("a");
      a.className = "btn ghost"; a.href = backHref; a.textContent = tr ? "← Geri" : "← Back";
      bar.appendChild(a);
    }
    var out = document.createElement("button");
    out.className = "btn red"; out.textContent = tr ? "Çıkış" : "Log out";
    out.addEventListener("click", Auth.logout);
    bar.appendChild(out);
  }

  /* ---------- mascot reactions ---------- */
  var LINES = {
    good: ["Nice one!", "You got it! 🎉", "Super!", "Well done!", "Brilliant!", "Keep going!"],
    bad: ["Almost!", "Try again!", "No worries 💪", "Next one is yours!"],
    idle: ["Let's learn!", "Ready?", "You can do it!"]
  };

  /* a page can swap these for another language */
  function setLines(obj) {
    Object.keys(obj || {}).forEach(function (k) { LINES[k] = obj[k]; });
  }

  function react(mood, customText) {
    var m = document.getElementById("mascot");
    var s = document.getElementById("speech");
    if (m) {
      m.classList.remove("cheer", "sad");
      void m.offsetWidth; // restart the animation
      if (mood === "good") m.classList.add("cheer");
      if (mood === "bad") m.classList.add("sad");
    }
    if (s) {
      var pool = LINES[mood] || LINES.idle;
      s.textContent = customText || pool[Math.floor(Math.random() * pool.length)];
    }
  }

  /* ---------- confetti ---------- */
  function confetti(count) {
    var cv = document.getElementById("confetti");
    if (!cv) { cv = document.createElement("canvas"); cv.id = "confetti"; document.body.appendChild(cv); }
    var ctx = cv.getContext("2d");
    cv.width = window.innerWidth; cv.height = window.innerHeight;

    var colors = ["#e30a17", "#ffc531", "#22b573", "#2f6fe4", "#7b5cf0", "#ff8a3d"];
    var bits = [];
    for (var i = 0; i < (count || 90); i++) {
      bits.push({
        x: Math.random() * cv.width,
        y: -20 - Math.random() * cv.height * 0.5,
        w: 6 + Math.random() * 8,
        h: 8 + Math.random() * 10,
        vy: 2 + Math.random() * 3.5,
        vx: -1.4 + Math.random() * 2.8,
        rot: Math.random() * Math.PI,
        vr: -0.12 + Math.random() * 0.24,
        c: colors[Math.floor(Math.random() * colors.length)]
      });
    }

    var frames = 0;
    (function draw() {
      frames++;
      ctx.clearRect(0, 0, cv.width, cv.height);
      bits.forEach(function (b) {
        b.x += b.vx; b.y += b.vy; b.rot += b.vr;
        ctx.save();
        ctx.translate(b.x, b.y);
        ctx.rotate(b.rot);
        ctx.fillStyle = b.c;
        ctx.fillRect(-b.w / 2, -b.h / 2, b.w, b.h);
        ctx.restore();
      });
      if (frames < 220) requestAnimationFrame(draw);
      else ctx.clearRect(0, 0, cv.width, cv.height);
    })();
  }

  /* ---------- live timer for the HUD ---------- */
  function startTimer(elId) {
    var el = document.getElementById(elId);
    if (!el) return function () {};
    var t0 = Date.now();
    var iv = setInterval(function () {
      var s = Math.floor((Date.now() - t0) / 1000);
      el.textContent = String(Math.floor(s / 60)).padStart(2, "0") + ":" + String(s % 60).padStart(2, "0");
    }, 1000);
    return function stop() { clearInterval(iv); return Date.now() - t0; };
  }

  window.EG = {
    cfg: CFG, Auth: Auth, Players: Players, Sound: Sound, Scores: Scores,
    speak: speak, voiceInfo: voiceInfo, shuffle: shuffle, pickSome: pickSome,
    buildTopbar: buildTopbar, react: react, setLines: setLines,
    confetti: confetti, startTimer: startTimer
  };
})();
