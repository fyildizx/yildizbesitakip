# Yıldız Çiftlik V13 — pilot sürüm

## Kurulum
1. V12'de her işletmenin JSON yedeğini alın. GitHub deposunun mevcut sürümünü saklayın.
2. ZIP içindeki dosyaları mevcut GitHub Pages deponuzun köküne yükleyin. CNAME ve Firebase yapılandırması korunmuştur.
3. Firebase Console > Realtime Database > Rules: mevcut kuralları yedekleyin. Yalnızca bu uygulamanın kullanıcıya özel users/UID yapısını kullandığını doğruladıktan sonra database.rules.json içeriğini yayınlayın. GitHub'a yüklemek kuralları etkinleştirmez.
4. İlk açılışı internetle yapın. İki cihazda eşitleme, çıkış, işletme değiştirme, arınma, transfer ve çevrimdışı açılışı test edin.

## Değişiklikler
- Hesap düzeyinde karşılaştırmalı Firebase transaction; başka cihazın değişikliği varsa yazma durur. Otomatik birleştirme yoktur. Çakışmada JSON yedeği alın; kayıtları elle karşılaştırın. V12 ile eşzamanlı kullanmayın.
- Tüm işletmelerin buluttan okunması ve JSON dışa aktarımı; çıkışta eşitleme beklenir.
- Patok kesiminde arınma kontrolü; transferde grup sağlık kayıtları ihtiyatlı biçimde hedefe kopyalanır. Küpe kayıtlı grupta kısmi transfer engellenir; tam transferde küpeler taşınır. Alış ve yem maliyeti ağırlıklı ortalamayla aktarılır.
- Şifre sıfırlama, PWA simgeleri, Firebase SDK önbelleği.
- Mevcut FCR ve geçmiş yem giderleri tahmin olarak etiketlendi; gerçek tüketim geçmişi bulunmadığından geriye dönük doğrulanamaz.

## Sınırlar
Canlı Firebase ve telefon testi yapılmadı. Offline ilk giriş desteklenmez; SDK önbelleği ilk çevrimiçi kurulumda oluşur. IndexedDB, kayıt bazlı otomatik birleştirme, gerçek tüketim defteri ve bireysel sağlık modeli henüz yoktur. Arınma kilidi uygulama düzeyindedir; veteriner kontrolünün yerini tutmaz. Bağımsız geçmiş kesim kayıtları ayrı işlevdir. V13 pilot kullanım içindir.
