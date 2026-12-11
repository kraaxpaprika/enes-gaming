# -*- coding: utf-8 -*-
"""
Türkçe seslendirme dosyalarını üretir (Microsoft Edge neural sesleri, tr-TR).
Çıktı: assets/audio/tr/*.mp3 + assets/audio/tr/manifest.json

Yeniden çalıştırmak güvenlidir: var olan dosyalar yeniden üretilmez.
"""
import asyncio, json, os, re, sys, unicodedata
import edge_tts

ROOT = os.path.dirname(os.path.abspath(__file__))
SITE = sys.argv[1] if len(sys.argv) > 1 else os.getcwd()
OUT = os.path.join(SITE, "assets", "audio", "tr")

VOICE_F = "tr-TR-EmelNeural"    # ana anlatıcı
VOICE_M = "tr-TR-AhmetNeural"   # erkek karakter replikleri

# ---------------------------------------------------------------- anahtar
TR_LOWER = str.maketrans({"İ": "i", "I": "ı", "İ": "i"})

def key_of(text):
    t = text.translate(TR_LOWER).lower()
    t = re.sub(r"\s+", " ", t).strip()
    return t

def slug(text):
    t = key_of(text)
    rep = {"ı": "i", "ş": "s", "ğ": "g", "ü": "u", "ö": "o", "ç": "c", "â": "a", "î": "i", "û": "u"}
    t = "".join(rep.get(c, c) for c in t)
    t = unicodedata.normalize("NFKD", t).encode("ascii", "ignore").decode()
    t = re.sub(r"[^a-z0-9]+", "-", t).strip("-")
    return t[:60] or "x"

# ---------------------------------------------------------------- metinler
def site_file(*p):
    return os.path.join(SITE, *p)

def read(*p):
    with open(site_file(*p), encoding="utf-8") as f:
        return f.read()

items = []   # (metin, ses)

def add(text, voice=VOICE_F):
    text = text.strip()
    if text:
        items.append((text, voice))

# --- Süper Kahramanlar: sabit cümleler --------------------------------
HEROES = [
    ("ENES",        "Enes hazır! Çok yükseğe zıplayabilirim!",            VOICE_M),
    ("FATİH MERT",  "Fatih Mert geliyor! Rüzgâr gibi koşarım!",           VOICE_M),
    ("ARİF",        "Arif burada! Benim bir kalbim daha var!",            VOICE_M),
    ("ZEHRA NİSA",  "Zehra Nisa uçmaya hazır! Havada bir daha zıplarım!", VOICE_F),
    ("SUAT ALP",    "Suat Alp geldi! Ballar bana doğru uçuyor!",          VOICE_M),
]
for name, line, v in HEROES:
    add(line, v)
    add("Tebrikler " + name + "! Bütün bölümleri bitirdin!")

LEVELS = [
    ("1. BÖLÜM — BAHÇE",             "Balları topla, 3 yıldızı bul ve bayrağa koş!"),
    ("2. BÖLÜM — ORMAN",             "Daha çok uçurum, daha çok arı! Dikkatli zıpla."),
    ("3. BÖLÜM — GÖKYÜZÜ KALESİ",    "Bulutların üstünde! Platformdan platforma zıpla."),
]
for name, intro in LEVELS:
    add(name.replace("—", ",") + ". " + intro)       # oyundaki cümlenin aynısı

add("Harika! Bölümü bitirdin.")
add("Olsun, tekrar deneyelim!")

# --- Araba Yarışı ----------------------------------------------------
add("Başla!")
add("Enes kazandı!")
add("Fatih Mert kazandı!")

# Spiker: öndekini takma adıyla anons eder. Cümleler araba-yarisi.html
# içindeki SPIKER ile birebir aynı olmalı ({n} = takma ad).
SPIKER_NICKS = ["Lamin Yamal", "Max Verstappen"]
SPIKER_LINES = [
    "{n} öne geçti!", "Ve {n} liderliği alıyor!", "İnanılmaz! {n} şimdi önde!",
    "{n} önde gidiyor!", "{n} hâlâ önde!", "{n} çok hızlı!",
    "{n} süper güç aldı!", "{n} turboya bastı!", "{n} kazandı! Şampiyon!",
]
for nick in SPIKER_NICKS:
    for line in SPIKER_LINES:
        add(line.format(n=nick), VOICE_M)
for line in ["Yarış başladı!", "Başa baş gidiyorlar!", "Çok çekişmeli bir yarış!",
             "Çarpışma! Ne yarış ama!", "Son düzlüğe girdik!"]:
    add(line, VOICE_M)

# --- Penaltı Atışları (spiker) — cümleler penalti.html ile birebir aynı
for name in ["Enes", "Fatih Mert"]:
    for line in ["{n} topun başında!", "Gol! {n} attı!",
                 "Kurtardı! {n} harika bir kurtarış yaptı!", "{n} penaltılarla kazandı!"]:
        add(line.format(n=name), VOICE_M)
for line in ["Penaltı atışları başlıyor!", "Altın vuruş!", "Elinden kaçtı! Gol!", "Direkten döndü!"]:
    add(line, VOICE_M)

# --- Türkiye İlleri ----------------------------------------------------
geo = json.loads(read("assets", "geo", "turkey.json"))
provinces = [f["n"] for f in geo["features"]]
for p in provinces:
    add(p + " nerede?")
add("Hangi il işaretli?")

# --- Kelime Tamamlama + Futbol ----------------------------------------
data = read("assets", "js", "data.js")

def js_array(var):
    i = data.index("window." + var)
    depth, start = 0, data.index("[", i)
    for j in range(start, len(data)):
        if data[j] == "[": depth += 1
        elif data[j] == "]":
            depth -= 1
            if depth == 0:
                return data[start:j + 1]
    raise ValueError(var)

for w in re.findall(r'word:\s*"([^"]+)"', js_array("TR_WORDS")):
    add(w)
for c in re.findall(r'name:\s*"([^"]+)"', js_array("FOOTBALL")):
    add(c)

# --- Matematik: sayılar (0-100, yüzler, bin) --------------------------
ONES = ["sıfır", "bir", "iki", "üç", "dört", "beş", "altı", "yedi", "sekiz", "dokuz"]
TENS = {10: "on", 20: "yirmi", 30: "otuz", 40: "kırk", 50: "elli",
        60: "altmış", 70: "yetmiş", 80: "seksen", 90: "doksan"}

def tr_number(n):
    if n < 10: return ONES[n]
    if n <= 100:
        if n == 100: return "yüz"
        t, o = (n // 10) * 10, n % 10
        return TENS[t] + ("" if o == 0 else " " + ONES[o])
    raise ValueError(n)

numbers = {}
for n in range(0, 101):
    numbers[n] = tr_number(n)
for h in range(1, 10):
    numbers[h * 100] = ("yüz" if h == 1 else ONES[h] + " yüz")
numbers[1000] = "bin"

for n, text in numbers.items():
    items.append(("num:%d" % n, (text, VOICE_F)))

# ---------------------------------------------------------------- üretim
os.makedirs(OUT, exist_ok=True)

jobs = []        # (dosya adı, okunacak metin, ses, manifest anahtarı)
seen = set()
for it in items:
    if isinstance(it[1], tuple):             # sayı kaydı
        mkey, (text, voice) = it
        fname = "num-%s.mp3" % mkey.split(":")[1]
    else:
        text, voice = it
        mkey = key_of(text)
        fname = slug(text) + ".mp3"
    if mkey in seen:
        continue
    seen.add(mkey)
    jobs.append((fname, text, voice, mkey))

manifest = {j[3]: j[0] for j in jobs}
todo = [j for j in jobs if not os.path.exists(os.path.join(OUT, j[0]))]
print("toplam %d parça, üretilecek %d" % (len(jobs), len(todo)), flush=True)

sem = asyncio.Semaphore(6)
done = [0]

async def one(fname, text, voice):
    async with sem:
        path = os.path.join(OUT, fname)
        tmp = path + ".part"
        for attempt in range(3):
            try:
                com = edge_tts.Communicate(text, voice, rate="-8%")
                await com.save(tmp)
                if os.path.getsize(tmp) > 500:
                    os.replace(tmp, path)
                    done[0] += 1
                    if done[0] % 25 == 0:
                        print("  %d/%d" % (done[0], len(todo)), flush=True)
                    return True
            except Exception as e:
                if attempt == 2:
                    print("HATA:", fname, e, flush=True)
                await asyncio.sleep(1.5 * (attempt + 1))
        return False

async def main():
    await asyncio.gather(*[one(f, t, v) for f, t, v, _ in todo])
    with open(os.path.join(OUT, "manifest.json"), "w", encoding="utf-8") as fh:
        json.dump({"voice": "tr-TR (Emel / Ahmet)", "clips": manifest}, fh,
                  ensure_ascii=False, indent=0, sort_keys=True)
    missing = [j[0] for j in jobs if not os.path.exists(os.path.join(OUT, j[0]))]
    print("bitti. eksik:", len(missing), missing[:5], flush=True)

asyncio.run(main())
