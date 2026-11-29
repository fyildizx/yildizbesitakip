# Yıldız Çiftlik V19 — saman hariç günlük hayvan başı yem

- Her patokta günlük toplam rasyondan saman çıkarılır ve hayvan sayısına bölünür. Üst günlük yem kartında aktif patokların hayvan sayısıyla ağırlıklı ortalaması gösterilir. Diğer kaba yemler ve katkılar dahildir. Bunlar girilen rasyona göre hesaplanır, fiili tüketim ölçümü değildir.
- Sıfır hayvanda gösterge hesaplanmaz. Pasif patoklar genel ortalamaya girmez.
- Stok, maliyet, Firebase eşitleme ve veri şeması değiştirilmemiştir. Önbellek V19.
- Test: `node tests/ration-summary.test.cjs`, `node tests/stock.test.cjs`, `node tests/live-sync.test.cjs`. Canlı Firebase ve telefon testi yapılmamıştır.

# Yıldız Çiftlik V18 — canlı eşitleme (önceki sürüm notları aşağıda)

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

## V13.1
Her açılışta ve bağlantı dönüşünde bulut kontrolü; dakikada bir tekrar kontrol. Çakışmada eşitleme göstergesine dokunarak iki kopyayı JSON olarak indirin. Otomatik birleştirme yoktur. Tam transferde sağlık kayıtları taşınır, kısmi transferde grup sağlık kayıtları ihtiyatlı biçimde kopyalanır. Zayiatta küpe seçimi yapılır ve kayıt zayiat geçmişinde saklanır. Günlük otomatik maliyet işlemlerinin tahmini fiyat/rasyon anlık görüntüsü JSON yedeğine eklenir; gerçek tüketim defteri değildir. SDK önbelleği tamamlanmadan yeni service worker etkinleşmez. İlk çevrimiçi kurulum gereklidir. Node ile `node tests/sync.test.cjs` çalıştırılabilir. Canlı Firebase ve telefon testleri yapılmamıştır.

## V13.2
- Bağımsız işletmelerdeki değişiklikler üç yönlü birleştirilir. Aynı işletmede eşzamanlı farklı değişiklikler güvenlik için elle kurtarmaya bırakılır.
- Stok sekmesinde gerçek yem tüketim defteri: ileriye dönük gerçek mod, ölçülen toplam kg ve birim maliyet kaydı; otomatik tahmini stok/maliyet düşümü kapanır. Geçmiş tahminler gerçek kayda dönüşmez. Her patok/yem tüketimi elle girilir; aynı kaydı iki kez girmeyin.
- IndexedDB hesap bazlı kurtarma kopyası; mevcut arayüz LocalStorage kullanmaya devam eder. İlk çevrimdışı kullanım öncesi çevrimiçi giriş ve service worker kurulumunun tamamlanması gerekir. Firebase SDK CDN üzerinden önbelleğe alınır.
- Canlı Firebase ve telefon testleri yapılmadı. Üretim verilerinden önce JSON yedeği alın ve ayrı test işletmesinde deneyin.

## V14 pilot (kısmi altyapı güncellemesi)
- Önce JSON yedeği alın ve ayrı test ortamında deneyin. Mevcut Firebase kuralları değişmedi.
- FCR iki tartım arasındaki başlangıç günü dahil, son tartım günü hariç kapatılmış gerçek tüketim günleriyle hesaplanır. Tartımlar gün başı kabul edilir. Sabit hayvan grubu gerekir; elle sayı değişiklikleri otomatik doğrulanmaz. Gün kapatmadan önce net tüketimi kontrol edin. Eski kayıtlar geriye dönük kapatılmaz.
- Kesimde küpeler arşivlenir. IndexedDB kurtarma kopyasında senkronizasyon tabanı da saklanır.
- Tam IndexedDB geçişi, kayıt bazlı bulut eşitleme, bireysel hayvan modeli ve SDK yerelleştirme tamamlanmadı. CDN erişimi bu ortamda başarısız. Canlı Firebase ve telefon testi yapılmadı.
- Test: node tests/sync.test.cjs ve node tests/fcr.test.cjs.

## V15 eşitleme güncellemesi
- Bağımsız işletmeler ve meta anahtarları üç yönlü birleştirilir.
- Aynı işletmede çözülemeyen değişikliklerde bulut sürümü esas alınır; iki sürüm IndexedDB ve Firebase `_syncRecovery` altında arşivlenir. Bulut sürümü yoksa yerel sürüm korunur. Durum yazısına dokunarak bulut arşivi indirilebilir. Arşiv otomatik geri yüklenmez.
- Başarısız eşitleme 15 saniye sonra yeniden denenir; eşzamanlı çağrılar tek işlemde toplanır.
- Canlı Firebase hesabında uçtan uca test yapılmamıştır. Güncellemeden önce JSON yedeği alın.

## V16
Patok yem girişleri günlük toplam kg olarak saklanır. Eski kg/baş kayıtları hayvan sayısı ile dönüştürülür. Şablonlar kg/baş olarak kalır ve uygulanırken toplam kg hesaplanır. Hayvan sayısı sıfır olan patoklar tüketim hesabına dahil edilmez. Tüm cihazları V16 sürümüne güncelleyin.

## V17 — Stok torba / kg
- Mevcut stok anahtarları kilogram olarak korunur; otomatik veya gerçek tüketim düşümü aynı kilogram değerinden yapılır.
- Her yem için ayrı çuval ağırlığı ve stok/fiyat birimi. Eski arpa ağırlığı varsa kullanılır, yoksa 43 kg; flake 40 kg, fabrika yemi 50 kg başlangıç değeridir. Kullanıcı kendi çuvalını doğrulamalıdır.
- Birim veya çuval ağırlığı değiştirilirken mevcut toplam kg ve TL/kg değişmez. Torba karşılığı standart ağırlığa göre hesaplanır; farklı ağırlıkta paketler fiziksel olarak ayrı takip edilmez.
- Stok girişi mevcut toplamı değiştirir; alım ekleme hareketi değildir. Giriş alanından çıkınca kaydedilir. Fiyatlar mevcut TL/kg alanına bağlanır. Değer güncel birim fiyat üzerinden tahmindir, muhasebe envanter maliyeti değildir.
- V16 eşitleme kodu değiştirilmedi. Önce yedek alın; tüm cihazları V17'ye güncelleyin. Canlı Firebase ve cihaz testi yapılmadı.

## V18 — Cihazlar arası canlı eşitleme
- Firebase Realtime Database üzerinde kullanıcıya özel `users/UID` canlı `value` dinleyicisi ve `.info/connected` bağlantı takibi eklendi. Değişiklikler alınırken mevcut karşılaştırmalı transaction korunur; dinleyici işlem önbelleğini de canlı tutar.
- Bulut değişikliğinde kısa gecikmeyle eşitleme, bağlantı dönüşünde tekrar eşitleme, 15 saniyelik yedek kontrol. Kendi yazım bildirimleri karşılaştırma ile sonsuz yazma döngüsü oluşturmaz.
- Aktif giriş alanı veya açık modal varsa uzaktan gelen yenileme ertelenir. Başka cihazın verisi alındığında gerektiğinde sayfa otomatik yenilenir. Kaydet düğmesi olan formları yenilemeden önce kaydedin.
- Çakışma güvenlik politikası V15 gibi kalır: aynı işletmede eşzamanlı farklı değişikliklerde bulut sürümü esas alınır, iki sürüm arşivlenir; arşiv otomatik geri yüklenmez.
- Bağlantı ve izin hataları durum satırında ayrıştırılır. Durum satırına tıklayarak eşitleme yeniden denenebilir; yeşil durumda kurtarma arşivi varsa indirilir.
- V16 patok toplamı ve V17 torba/kg stok sistemi korunmuştur. Firebase kuralları değiştirilmedi.
- Test: `node --check script.js`, `node --check sw.js`, `node tests/stock.test.cjs`, `node tests/live-sync.test.cjs`. Canlı eşitleme testi Firebase davranışını taklit eden yerel iki istemciyle yapılır; gerçek Firebase hesabında, telefonda veya GitHub Pages üzerinde doğrulanmamıştır.
- Kurulum: her cihazda JSON yedeği alıp tüm cihazları aynı sürüme yükseltin. Aynı Firebase hesabı ve aynı işletmeyi kullanın. Bir test kaydını cihaz A'da değiştirin ve cihaz B'de otomatik güncellemeyi kontrol edin; sonra tersini deneyin. Yetki hatası görülürse Firebase Realtime Database Rules ekranını kontrol edin; kuralları herkese açık yapmayın.

## V20 — Gider geçmişi
- Üstteki Kesim Net Kâr kartı kaldırıldı; Kesim & Geçmiş modülü korunur.
- Gider Geçmişi sekmesi mevcut `yemMaliyetGecmisi`, `gercekYemDefteri` ve `giderler` kayıtlarını değişiklik yapmadan okur. Otomatik dönem kayıtları günlük satırlara dağıtılır (başlangıç dahil, bitiş hariç). Tarih, patok ve kategori filtreleri; günlük/haftalık/aylık/yıllık grafik, yem fiyat ve miktar detayları, filtreli CSV vardır.
- Manuel giderler düzenlenebilir; isteğe bağlı patok numarası yalnızca rapor etiketidir, genel gider dağıtımını değiştirmez. Yem Alımı kategorisi, rasyon maliyetine ikinci kez eklenmemesi için genel gider payı hesabından çıkarıldı; harcama listesinde korunur. Eski kayıtları doğru kategoriye ayırın.
- Ölçülmüş tüketim, tahmini tüketim ve nakit harcama ayrı toplamlar olarak gösterilir. Otomatik geçmiş, uygulama açılışında önceki dönem üzerinden oluşan tahmini kayıtlardır; kapalı kaldığı günler son rasyon/fiyatla hesaplanabilir. Kayıt olmayan dönemler doldurulmaz. Patok numarası kayıt sırasındaki numaradır; numara sonradan yeniden kullanılabilir.
- Stok alış partisi / ağırlıklı ortalama maliyet muhasebesi bu sürümde yoktur. Gerçek tüketim kaydı mevcut mod üzerinden yapılır. Firebase eşitleme altyapısı değiştirilmedi; tüm cihazları V20'ye yükseltin, önce JSON yedek alın.
- Testler: `node --check script.js`, `node --check sw.js`, `node tests/history.test.cjs`, `node tests/stock.test.cjs`, `node tests/ration-summary.test.cjs`, `node tests/live-sync.test.cjs`. Canlı Firebase test edilmedi.

## V21 — Damızlık ve süt yönetimi
- Sürü kartları: eski inek kayıtları aynı anahtarda kalır; ırk, anne/baba, doğum, alış fiyatı, cinsiyet, laktasyon ve durum eklenir. Sürü dışı bırakma geçmişi silmez.
- Bireysel sağım: aynı hayvan/tarih için sabah-akşam miktarı ve ayrılan süt güncellenebilir; aylık kayıt özeti ve ardışık iki gün arasında %20'den büyük düşüş uyarısı (işletme içi kontrol eşiği, tanı değildir). Süt satış kayıtları ayrı tutulur.
- Üreme: tohumlama, kızgınlık, pozitif/negatif kontrol, kuruya çıkarma, doğum ve düşük geçmişi. Tahmini doğum 283 gün, kontrol hatırlatıcısı 30 gün varsayımıdır; veteriner planı esas alınır.
- Buzağı kartı, sağlık/tartım, ağız sütü, sütten kesme ve aynı karma işletmede erkek buzağı besi patokuna iç transfer. İç transfer satış geliri değildir. Aktarım öncesinde hedef patok rasyonunu ve ağırlıklarını kontrol edin.
- Grup toplamı yem rasyonu, kg/torba ortak stok. Rasyon kaydetmek stok düşmez. Tarihli tüketim kaydı aynı grup/gün için yalnız bir kez stok düşer; fiyatı kayıt anında sabitlenir. Damızlık tüketimi otomatik varsayılmaz, kullanıcı kaydeder. Eski sağmal hesaplayıcısı korunur. Yeni yemlerde besin analiz değerleri otomatik belirlenmez.
- Sağlık gideri, ek gelir/gider, süt satışı ve gerçekleşen yem maliyeti dönem raporu ve CSV. Yem alımı ayrıca nakit harcama olarak görünür. Eski tarihler için kaydedilmemiş tüketim ve giderler oluşturulmaz; V20 genel giderleri otomatik damızlığa atanmaz. Karma işletme raporu besi ve damızlık göstergelerini yan yana verir; gerçekleşmemiş kesim kârı ve farklı muhasebe esasları tek net kârda toplanmaz. Stok parti maliyeti/amortisman, ayrı işletmeler arası otomatik transfer ve birleşik kesin kâr muhasebesi yoktur.
- V18 eşitleme kodu korunmuştur. Aynı çiftlikte eşzamanlı çakışmalarda mevcut bulut önceliği ve kurtarma arşivi geçerlidir. Tüm cihazları V21'e güncelleyin ve önce JSON yedek alın.
- Test: Node V17–V20 testleri başarılı. V21 yerel Chromium DOM testi (taklit auth/depolama) hayvan kartı, sağım, gebelik, buzağı, stok ve yinelenen tüketim engeli, sağlık gideri, finans ve transfer işlemlerinde başarılı. Yerel HTTP erişimi ortam politikasıyla engellendiğinden tam PWA/servis çalışanı testi ve canlı Firebase testi yapılmadı.

## V22 – Rasyon analizi
HP/ME varsayılanları kuru madde esaslı tahmin olarak yorumlanır; eski kayıtların etikete göre girilmiş olması halinde yem kartından `yas` seçilmelidir. Toplam rasyon katkılar dahil hesaplanır. Günlük değerler sunulan yem miktarıdır, gerçek tüketim değildir. HP hedefi yaklaşık doğrusal tarama, enerji hedefi NRC tipi net enerji denklemlerine dayalı basitleştirilmiş modeldir; doğrulanmış NASEM uygulaması değildir. NDF/ADF/nişasta/Ca/P kullanıcı verisi gerektirir. Soğuk stres ve ırk düzeltmeleri uygulanmamıştır. Varsayılan yem tablosu laboratuvarla doğrulanmamıştır.

## V23 – Akıllı rasyon önerisi
Mevcut pozitif miktarlı yemlerle, yaklaşık V22 ihtiyaç modeli ve %20 kaba yem KM tarama sınırı kullanılarak yerel arama yapılır. Her yem mevcut miktarın %70–130 aralığında tutulur; saman sabitlenebilir. Stok modu diğer aktif besi patoklarının bir günlük planını düşer; damızlık rezervlerini kapsamaz. Küresel optimum veya tam NASEM doğrulaması değildir. Nişasta, etkin lif ve mineraller optimizasyon kısıtı değildir. Uzman doğrulaması ve kademeli geçiş gereklidir. Öneriyi kaydetmek günlük planı değiştirir, gerçek tüketim kaydı oluşturmaz.
