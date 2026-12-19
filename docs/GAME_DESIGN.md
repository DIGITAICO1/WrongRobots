# WrongRobots — Tasarım Dokümanı

## 1. Özet

Kronos Robotik fabrikasında bir virüs robotları kontrolden çıkardı. 2–6 kişilik bir temizlik ekibi, belediye başkanının telsiz rehberliğinde fabrikaya girer; elektriği geri getirir, kontrol odasındaki terminalden virüsü siler. Oyun sadece çok oyunculu, oda tabanlı, 3B birinci şahıs ve korku atmosferlidir.

## 2. Hikaye

**Perde 1 — Giriş (brifing).** Gece 03:12, Kronos Robotik'in güncelleme sunucusuna WRONG.EXE sızmıştır. Robotlar komut dinlemez, fabrikaya giren dönmemiştir, şehrin elektriği düşmüştür. Belediye Başkanı Selin Karaca ekibi arar.

**Perde 2 — Karanlık.** Ana şalter kapalı. Ekip üç güvenlik sigortasını bulup merkez salondaki jeneratöre takar. Telsizden Başkan Karaca yönlendirir. Fabrikadaki notlar ipucu verir: teknisyen E. Aras'ın vardiya notu, güvenlik şefinin uyarısı.

**Perde 3 — Alarm.** Üçüncü sigorta takılınca jeneratör çalışır, alarm öter, robotlar yeni dalgayla gelir ve kuzey geçidi açılır.

**Perde 4 — Silme.** Ekip kontrol odasına geçer, terminalde "N.K." adlı harici kullanıcının virüsü bilerek yüklediğini görür. Terminal ele geçirilir ve silme işlemi sürerken (30 sn, kalabalık ekiple daha hızlı) robot dalgaları gelmeye devam eder.

**Son.** Başarırsanız virüs silinir ama kaynağın dışarıdan olduğu ortaya çıkar (devam hikayesi için kanca). Hepiniz düşerseniz telsiz kesilir.

## 3. Oynanış döngüsü

1. Lobi: oda kur/katıl, karakter özelleştir, herkes hazır olunca kaptan başlatır
2. Brifing (7 sn), robotlar hareketsiz
3. Fabrikayı keşfet, sigortaları bul (haritada 3 farklı köşe), jeneratöre getir
4. Geçit açılınca kontrol odasına git, terminali tut, dalgalara karşı koru
5. Kazan ya da hepiniz düşünce kaybet. Sonuç ekranı, 25 sn sonra otomatik lobiye dönüş

## 4. Korku tasarımı

- Çok karanlık sahne, sadece el feneri ve bozuk tavan lambaları. Fener ışığı robotları çeker (görüş mesafesi 1.8 kat)
- Koşmak gürültü yapar (duyulma mesafesi artar). Silah sesi 30 m içindeki robotları çeker
- Mermi kıt (12'lik şarjör, 24 yedek, haritada 7 cephane kutusu)
- Kalp atışı: yakında robot varsa hızlanır. Ortam sesleri, uzaktan metal gürültüleri
- Uzaktan gelen "alert" sesi, havalandırmadan çıkan robot dalgaları

## 5. Robotlar

| Tür | Can | Hız (devriye / kovalama) | Hasar | Not |
|---|---|---|---|---|
| Gezgin | 3 | 1.6 / 3.0 | 12 | Dengeli |
| Koşucu | 2 | 2.2 / 5.0 | 8 | Hızlı, geniş görüş |
| Ağır | 9 | 1.2 / 2.6 | 30 | Yavaş, çok dayanıklı, vurunca neredeyse sersemlemez |

Yapay zekâ: devriye → (görür/duyar) → araştırma → kovalama → saldırı hazırlığı (kısa uyarı) → vuruş. Hedefi 4 sn görmezse son bilinen konuma gider. A* ile ızgarada yol bulur.

## 6. Oyuncu

- 100 can, 0'a düşünce "yere düşer" (45 sn). Arkadaşı E'ye 3 sn basılı tutarak diriltir (40 canla kalkar)
- 45 sn içinde diriltilmezse kaybedilir ve ekibi izler
- Taşıdığı sigorta düşünce yere bırakılır
- EMP tabancası: hitscan, 12'lik şarjör, 1.6 sn şarjör değiştirme

## 7. Karakter özelleştirme

Tulum (10 renk), vizör (8), kol bandı (8), kask (Standart, Kukuletalı, Gaz Maskesi, Kubbe), sırt çantası (Yok, Oksijen Tüpü, Telsiz Anteni, Pil Bloğu). Tarayıcıda (localStorage) hatırlanır, lobide değiştirilebilir. Diğer oyuncular seni bu görünümle görür.

## 8. Harita

36×26 hücrelik (her hücre 4 m) tek kat: Yükleme rampası (başlangıç) → Bakım koridoru → Montaj salonu → Merkez salon (jeneratör) → Fırın, Depo → Ön salon → (kapı) → Kontrol odası (terminal). `game/mapdata.py` içinde ızgara olarak tanımlı, sunucu ve istemci aynı veriyi kullanır. Yeni oda eklemek için `ROOMS` ve nesne listelerini düzenlemek yeterli.

## 9. Teknik mimari

- **Sunucu:** Python, Starlette + uvicorn, tek WebSocket (`/ws`), JSON mesajları. Her oda kendi asyncio görevinde 15 Hz simülasyon yürütür
- **Yetki dağılımı:** Oyuncu hareketi istemciden gelir ve sunucuda hız/duvar kontrolüyle doğrulanır (ışınlanma reddedilir, oyuncu geri çekilir). Robotlar, hasar, mermi, hedefler, kazanma/kaybetme tamamen sunucuda
- **İstemci:** Three.js, 130 ms geriden enterpolasyon, sunucu olayları (ateş, vuruş, ölüm…) ses ve efekte çevrilir. Tüm modeller ve sesler kodla üretilir
- **Dayanıklılık:** Mesaj boyutu ve hız sınırı, geçersiz girdi temizleme, oda/bağlantı sınırı, host ayrılınca yeni kaptan
- **Ölçek:** Tek instance, bellekte durum. Simülasyon adımı 6 oyuncu + 24 robotla ~0.2 ms

## 10. Sonraki adımlar

- Yeni bölümler (soğutma tesisi, yeraltı) ve ilerleme hikayesi (N.K. kim?)
- Yeni robot türleri (tırmanan, ışığı söndüren, patlayıcı)
- Kalıcı ilerleme: hesap, açılan kask/tulum, görev istatistikleri (veritabanı gerekir)
- Mobil kontroller, kontrol ayarları (hassasiyet, ters Y)
- Redis ile çoklu instance, bölge seçimi
