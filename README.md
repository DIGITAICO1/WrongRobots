# WrongRobots

Virüslü bir robot fabrikasını temizlemek için 6 kişiye kadar birlikte oynanan, tarayıcıda çalışan çok oyunculu (co-op) korku oyunu.

**Hikaye:** Kronos Robotik fabrikasının güncelleme sunucusuna WRONG.EXE adlı bir virüs sızdı ve robotlar kontrolden çıktı. Şehrin başkanı Selin Karaca ekibinizi içeri gönderiyor: bodrumda el fenerini bul, 3 sigortayı jeneratöre tak, asansörle 4 kat boyunca yüksel (2. kattan sunucu indir, 3. kat Prototip Laboratuvarı'nda rölesi çalıştır) ve virüsü 4. kat Çekirdek terminalinden sil.

- **Tek başına da oynanır** (en az oyuncu varsayılan 1), 6 kişiye kadar co-op. Oda kur / kodla ya da davet bağlantısıyla katıl
- **5 katlı fabrika:** B1 Bodrum (soyunma odası, pompa, motor odası, kazan, depo), 1. kat Üretim (kafeterya, şarj istasyonu, güvenlik ofisi, lavabo), 2. kat Kontrol (arşiv, sunucu odası, kontrol odası), 3. kat Prototip Laboratuvarı (steril oda, beşik odası, dekontaminasyon), 4. kat Çekirdek (kasa, terminal salonu). Her katta güvenlik odası. Asansör, kartlı kapılar, elektrik kapısı
- **Harita:** her odanın tabelası var, sağ üstte mini harita, **M** ile 5 katın büyük haritası. Hedef nabız atan işaretle gösterilir
- **Envanter (3 slot):** E ile alınır, 1-2-3 ya da fare tekerleği ile seçilir, Q kullan, G bırak. El feneri ayrı ekipmandır, pili biter; pil bulup Q ile doldur
- **Saklı ganimet:** dolaplar ve sandıklar (E ile aç). Bazı dolaplarda robot saklanır
- **Görevler:** 3 sigorta, kilitlenme konsolu (basılı tut), kill switch indirme, silme terminali. Kartlar ve anahtarlar bulunur
- **Korku:** yerde cesetler ve kan, su birikintileri (suda koşarsan duyulursun), yerde yatan uyuyan robotlar, ışık kesilmesi, dolap/havalandırma jumpscare'leri, ekran kenarları karanlık (merkez aydınlık)
- **Robotlar:** Gezgin, Koşucu (koşmandan hızlı), Ağır ve **Prototip** (uzun, kollar yere kadar, kovalamayı bırakmaz). Atılma saldırısından zıplayarak kaçabilirsin
- **Enerji (stamina)** çubuğu: koşma ve zıplama enerji harcar
- **Dil:** oyun İngilizce başlar; kaptan lobide İngilizce/Türkçe seçer. İsteğe bağlı küfürlü konuşma, zorluk (Kolay/Normal/Kabus). Karakterler birbirleriyle önceden yazılmış (scripted) sohbetler yapar ve tarayıcı konuşma sentezi ile seslendirilir
- Karakter özelleştirme: tulum, vizör, kol bandı, 4 kask, 4 sırt çantası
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
| `MIN_PLAYERS` | `1` | Oyunu başlatmak için en az oyuncu (zorunlu çok oyunculu için `2` yap) |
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

## Tam ekran / uygulama olarak yükleme

Giriş ekranında tıklayınca oyun otomatik tam ekrana geçer (tarayıcılar bunu yalnızca tıklama/tuş sonrası izin verir). Oyun içinde duraklatma ekranından ya da ⛶ düğmesinden tekrar açılır; F11 de çalışır. Chrome'da adres çubuğundaki "Yükle" düğmesiyle (ya da menüden "Uygulamayı yükle") oyunu sekmesiz, kendi penceresinde açabilirsin — `manifest.webmanifest` bunu `fullscreen` olarak ister.

## Kontroller

WASD yürü · Shift koş · Boşluk zıpla · Fare nişan · Sol tık ateş · R şarjör · F el feneri · E etkileşim (diriltme/konsol/terminal için basılı tut, notu kapatmak için tekrar E) · Q eşya kullan · G eşya bırak · 1-2-3 veya fare tekerleği slot seç · M harita · Enter sohbet · Ölünce Boşluk: izlenen oyuncuyu değiştir

## Testler

```bash
python -m pytest -q tests
```

## Sonraki adımlar için fikirler

Bkz. `docs/GAME_DESIGN.md` (yeni bölümler, yeni robotlar, ilerleme sistemi).
