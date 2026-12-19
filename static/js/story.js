// Hikaye ve arayüz metinleri (Türkçe). Başka dil eklemek istersen bu dosyayı çoğaltman yeterli.
export const STORY = {
  title: "WRONG ROBOTS",
  tagline: "Kronos Robotik fabrikası. Gece vardiyası. Işıklar sönük.",
  intro: [
    "Gece 03:12. Kronos Robotik fabrikasının güncelleme sunucusuna sızan WRONG.EXE adlı virüs, üretim hattındaki robotların güvenlik protokollerini bozdu.",
    "Robotlar artık komut dinlemiyor. Fabrikaya giren kimse geri çıkmadı. Şehrin elektriği düştü.",
    "Belediye Başkanı Selin Karaca son çare olarak sizi arıyor: ekibiniz fabrikaya girecek, ana jeneratörü çalıştırıp kontrol odasındaki terminalden virüsü silecek.",
  ],
  brief: [
    "BAŞKAN KARACA — TELSİZ",
    "Ekip, beni duyuyor musunuz? Fabrikanın ana şalteri kapalı.",
    "Üç güvenlik sigortası bulup merkez salondaki jeneratöre takın. Sonra kontrol odasına geçin.",
    "Robotlar ışığı ve gürültüyü fark ediyor. Fenerinizi akıllıca kullanın. Koşmak sizi ele verir.",
  ],
  radio: {
    start: "Başkan Karaca: Ekip, içeridesiniz. Üç sigorta bulun, jeneratöre takın. Sessiz olun.",
    f1: "Başkan Karaca: Bir sigorta tamam. İki tane daha var, durmayın.",
    f2: "Başkan Karaca: İki sigorta! Sonuncuyu bulun, jeneratör neredeyse hazır.",
    gen: "Başkan Karaca: Jeneratör çalıştı ama alarm da çalıyor! Kuzeydeki geçit açıldı. Kontrol odasına gidin, hemen!",
    term: "Başkan Karaca: Terminal bağlandı, silme işlemi başladı. Bitene kadar terminali bırakmayın!",
    win: "Başkan Karaca: Virüs silindi... robotlar duruyor. Başardınız! Ama kayıtlar WRONG.EXE'nin fabrikaya dışarıdan yüklendiğini söylüyor. Bu daha bitmedi.",
    lose: "Telsiz: ...bağlantı koptu. Ekip, cevap verin... Ekip?",
  },
  notes: [
    { title: "Vardiya Notu — Teknisyen E. Aras", text: "Güncelleme sunucusu gece 03:00'te kendi kendine yeniden başladı. Üretim hattındaki robotlar 'yanlış' parti kodları çalıştırıyor. Yönetim 'önemli değil' dedi. Ben eve gidiyorum." },
    { title: "Güvenlik Şefi'nin Notu", text: "Kapı kilitlerini robotlar yönetiyor, bizi içeride bıraktılar. Işığı seviyorlar. Hayır, tersi: ışığı görünce geliyorlar. Fenerinizi kısa kullanın. Koşmayın, sesinizi duyuyorlar." },
    { title: "Terminal Kaydı — Kontrol Odası", text: "WRONG.EXE kaynağı: harici kullanıcı 'N.K.' Yükleme zamanı: 02:47. Fabrikanın içinden değil. Biri bunu bilerek yaptı." },
  ],
  hints: [
    "Robotlar ışığı ve koşmayı fark eder. Fener kapalıyken daha zor görünürsün.",
    "Yere düşen arkadaşını E tuşunu basılı tutarak diriltebilirsin.",
    "Mermi kıt. Ağır robotları kalabalık halde ve köşelerde vurmak daha güvenli.",
    "Terminali birden fazla kişi tutarsa silme işlemi hızlanır.",
  ],
  helmets: ["Standart", "Kukuletalı", "Gaz Maskesi", "Kubbe"],
  packs: ["Yok", "Oksijen Tüpü", "Telsiz Anteni", "Pil Bloğu"],
  robotNames: ["Gezgin", "Koşucu", "Ağır"],
  end: {
    win: ["GÖREV TAMAMLANDI", "Fabrika temizlendi. Şehrin ışıkları geri geliyor... ama WRONG.EXE'nin kaynağı hâlâ ortada."],
    lose: ["GÖREV BAŞARISIZ", "Ekip düştü. Fabrikadaki robotlar sessizce beklemeye devam ediyor."],
  },
};
