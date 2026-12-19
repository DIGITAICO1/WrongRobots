# WrongRobots

Virüslü bir robot fabrikasını temizlemek için 6 kişiye kadar birlikte oynanan, tarayıcıda çalışan çok oyunculu (co-op) korku oyunu.

**Hikaye:** Kronos Robotik fabrikasının güncelleme sunucusuna WRONG.EXE adlı bir virüs sızdı ve robotlar kontrolden çıktı. Şehrin başkanı Selin Karaca ekibinizi fabrikaya gönderiyor: 3 sigortayı bulup jeneratöre takın, kuzey geçidinden kontrol odasına girin ve terminalden virüsü silin.

- Oda kur / oda koduyla ya da davet bağlantısıyla katıl, açık odaları listede gör (en fazla 6 oyuncu)
- Karakter özelleştirme: tulum, vizör, kol bandı renkleri, 4 kask, 4 sırt çantası (tarayıcıda hatırlanır)
- 3 tür robot (Gezgin, Koşucu, Ağır). Işığa ve koşmaya tepki verirler. Fener kapalıyken zor görünürsün
- Yere düşen arkadaşı diriltme, ortak terminal, telsiz hikayesi, bulunabilir notlar
- Sesler kodla üretilir (ses dosyası yok)

## Dosya yapısı

```
main.py              Starlette uygulaması (HTTP + WebSocket)
requirements.txt     starlette + uvicorn[standard]
game/                sunucu: oda sistemi, harita, robot yapay zekası, oyun kuralları
static/              tarayıcı: index.html, style.css, js/ (Three.js ile 3B oyun)
tests/               sunucu testleri (python -m pytest -q tests)
docs/GAME_DESIGN.md  tasarım dokümanı
render.yaml          (isteğe bağlı) Render blueprint
```

## Render'a kurulum

Render > New > **Web Service** > GitHub repo'nu seç, sonra:

| Alan | Değer |
|---|---|
| Language | Python 3 |
| Root Directory | boş bırak |
| Build Command | `pip install -r requirements.txt` |
| Start Command | `uvicorn main:app --host 0.0.0.0 --port $PORT` |
| Health Check Path (Advanced) | `/health` |

Her `git push` otomatik deploy tetikler. Render WebSocket'i destekler, ek ayar gerekmez.

**Ortam değişkenleri (isteğe bağlı):**

| Ad | Varsayılan | Anlamı |
|---|---|---|
| `MIN_PLAYERS` | `2` | Oyunu başlatmak için en az oyuncu. Tek başına denemek için `1` yap |
| `MAX_ROOMS` | `25` | Aynı anda en fazla oda |
| `MAX_CONNECTIONS` | `150` | Aynı anda en fazla bağlantı |
| `PYTHON_VERSION` | Render varsayılanı | Örn. `3.12.8` |

**Ücretsiz plan notu:** Sunucu 15 dakika işlemsiz kalınca uyur; ilk bağlanan oyuncu yarım dakika bekleyebilir. Oyun durumu bellekte tutulduğu için sunucu yeniden başlarsa açık odalar kapanır. Tek bir instance çalıştır (birden fazla instance'ta odalar paylaşılmaz).

## Yerelde çalıştırma

```bash
pip install -r requirements.txt
uvicorn main:app --reload
# http://localhost:8000
```

Three.js varsayılan olarak CDN'den yüklenir (jsdelivr, olmazsa unpkg). Çevrimdışı çalışmak istersen `three.module.js` (sürüm 0.160.0) dosyasını `static/vendor/` klasörüne koy, otomatik kullanılır.

## Kontroller

WASD yürü · Shift koş · Fare nişan · Sol tık ateş · R şarjör · F fener · E etkileşim (diriltme ve terminal için basılı tut) · Enter sohbet · Boşluk (düşünce) izlediğin oyuncuyu değiştir

## Testler

```bash
python -m pytest -q tests
```

## Sonraki adımlar için fikirler

Bkz. `docs/GAME_DESIGN.md` (yeni bölümler, yeni robotlar, ilerleme sistemi).
