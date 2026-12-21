# WrongRobots — Tasarım Dokümanı

## 1. Özet

Kronos Robotik fabrikasında bir virüs robotları kontrolden çıkardı. 2–6 kişilik bir temizlik ekibi, belediye başkanının telsiz rehberliğinde fabrikaya girer; elektriği geri getirir, kontrol odasındaki terminalden virüsü siler. Oyun sadece çok oyunculu, oda tabanlı, 3B birinci şahıs ve korku atmosferlidir.

## 2. Hikaye

**Perde 1 — Giriş (brifing).** Gece 03:12, Kronos Robotik'in güncelleme sunucusuna WRONG.EXE sızmıştır. Robotlar komut dinlemez, fabrikaya giren dönmemiştir, şehrin elektriği düşmüştür. Belediye Başkanı Selin Karaca ekibi arar.

**Perde 2 — Karanlık.** Ana şalter kapalı. Ekip üç güvenlik sigortasını bulup merkez salondaki jeneratöre takar. Telsizden Başkan Karaca yönlendirir. Fabrikadaki notlar ipucu verir: teknisyen E. Aras'ın vardiya notu, güvenlik şefinin uyarısı.

**Perde 3 — Alarm.** Üçüncü sigorta takılınca jeneratör çalışır, alarm öter, robotlar yeni dalgayla gelir ve kuzey geçidi açılır.

**Perde 4 — Silme.** Ekip kontrol odasına geçer, terminalde "N.K." adlı harici kullanıcının virüsü bilerek yüklediğini görür. Terminal ele geçirilir ve silme işlemi sürerken (30 sn, kalabalık ekiple daha hızlı) robot dalgaları gelmeye devam eder.

**Son.** Başarırsanız virüs silinir ama kaynağın dışarıdan olduğu ortaya çıkar (devam hikayesi için kanca). Hepiniz düşerseniz telsiz kesilir.

## 3. Oynanış döngüsü (v2: 3 katlı fabrika)

1. Lobi: oda kur/katıl, karakter özelleştir. Kaptan dil (EN/TR), küfürlü konuşma ve zorluğu seçer
2. Brifing (8 sn), robotlar hareketsiz. Hedef: bodrumda dolaplardan **el fenerini** bul
3. **B1 Bodrum:** 3 sigorta (dolap, depo sandığı, yerde) → motor odasındaki jeneratör. Enerji gelir, alarm çalar, elektrik kapısı ve asansör açılır
4. **1. kat:** kafeterya sandığından kırmızı kart → güvenlik ofisi → konsolu 14 sn basılı tut (kilitlenme kalkar, robotlar gelir) → mavi kart
5. **2. kat:** mavi kartla sunucu odası → kill switch indir (25 sn tut) → silme anahtarı düşer → kontrol odası terminaline tak ve 35 sn tut. Terminali korurken dalgalar gelir
6. Kazan ya da hepiniz düşünce kaybet. Sonuç ekranı, 25 sn sonra lobiye dönüş. Süre ~25-40 dk (tek başına daha uzun)

## 4. Korku tasarımı

- Enerji gelmeden tavan lambaları sönük, yalnızca kırmızı acil ışıklar. Ekranın **kenarları karanlık**, merkez (fener) aydınlık
- El feneri ayrı ekipman, pili ~7 dk. Pil bulunup Q ile doldurulur; pil azalınca titrer
- Suda koşmak/yürümek şapırtı yapar, robotlar 3 oda öteden duyar
- Cesetler ve kan gölleri, yerde uyuyan (dormant) robotlar yaklaşınca uyanır, dolap tuzakları (jumpscare), ışık kesilmeleri, ani gürültüler, "ambush" ve Prototip bölgeleri
- Mermi kıt. Kalp atışı yakın robotla hızlanır. Zıplayarak atılma saldırısından kaçılır
- Karakterler birbirleriyle önceden yazılmış sohbetler yapar (tek/iki/üç kişilik) ve olaylara tepki verir ("bark"). Küfür kaptan ayarıyla açılır/kapanır

## 5. Robotlar

| Tür | Can | Devriye / kovalama (m/s) | Hasar | Not |
|---|---|---|---|---|
| Gezgin | 3 | 2.0 / 5.4 | 14 | Atılma saldırısı |
| Koşucu | 2 | 2.8 / 8.4 | 9 | Koşudan (6.0) hızlı: kaçılamaz, yalnızca zıplayıp vurulur/saklanılır |
| Ağır | 10 | 1.4 / 4.4 | 32 | Yavaş, dayanıklı |
| Prototip | 16 | 3.2 / 7.2 | 38 | Uzun, 22 m görüş, 16 m duyma, 12 sn takip, avcı olarak ilerleyen zamanda gelir |

Durumlar: devriye, araştırma, kovalama, atılma hazırlığı, sersem, uyuyan, uyanıyor. A* yol bulma, kapıları açabilir (kilitli kapıları açamaz). Zorluk: hız, sayı, hasar ve avcı gecikmesi çarpanları.

## 6. Oyuncu

- 100 can, 0'da "yere düşer" (45 sn), arkadaşı E basılı tutarak diriltir
- **Enerji:** koşma sürekli, zıplama 10 harcar; bitince 30'a kadar koşamaz
- **Envanter:** 3 slot (pil, ilk yardım, sigorta, kartlar, silme anahtarı); el feneri ve mühimmat slot kullanmaz
- EMP tabancası: hitscan, 12'lik şarjör

## 7. Karakter özelleştirme

Tulum (10 renk), vizör (8), kol bandı (8), kask (4), sırt çantası (4). Tarayıcıda hatırlanır.

## 8. Harita

Her kat 40×28 hücre (hücre 4 m), `game/levels.py` içinde tanımlı; sunucu ve istemci aynı veriyi kullanır. Ortak asansör hücresi (16,2). Yönlendirme: oda tabelaları, mini harita ve **M** ile 3 katlı büyük harita, hedef nabız işareti, üstte kat/oda adı.

## 9. Teknik mimari

- **Sunucu:** Python, Starlette + uvicorn, tek WebSocket (`/ws`), JSON mesajları. Her oda kendi asyncio görevinde 15 Hz simülasyon yürütür
- **Yetki dağılımı:** Oyuncu hareketi istemciden gelir ve sunucuda hız/duvar kontrolüyle doğrulanır (ışınlanma reddedilir, oyuncu geri çekilir). Robotlar, hasar, mermi, hedefler, kazanma/kaybetme tamamen sunucuda
- **İstemci:** Three.js, 130 ms geriden enterpolasyon, sunucu olayları (ateş, vuruş, ölüm…) ses ve efekte çevrilir. Tüm modeller ve sesler kodla üretilir
- **Dayanıklılık:** Mesaj boyutu ve hız sınırı, geçersiz girdi temizleme, oda/bağlantı sınırı, host ayrılınca yeni kaptan
- **Ölçek:** Tek instance, bellekte durum. Simülasyon adımı 6 oyuncu + 24 robotla ~0.2 ms

## 10. Sonraki adımlar

- Yeni bölümler ve ilerleme hikayesi (N.K. kim?), gerçek ses kaydı ile seslendirme
- Yeni robot türleri (tırmanan, ışığı söndüren, patlayıcı)
- Kalıcı ilerleme: hesap, açılan kask/tulum, görev istatistikleri (veritabanı gerekir)
- Mobil kontroller, kontrol ayarları (hassasiyet, ters Y)
- Redis ile çoklu instance, bölge seçimi
