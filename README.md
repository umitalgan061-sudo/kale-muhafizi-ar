# Kale Muhafızı AR

[Oyunu aç](https://kale-muhafizi-ar.onrender.com/) · Türkçe, mobil tarayıcıda çalışan 3B kale savunma oyunu.

## Masada oyna

1. WebGL 2 destekleyen güncel bir tarayıcıda **Kamerayla oyna** seçeneğini aç ve kamera izni ver. İyi aydınlatılmış, düz, desenli ve ekranda büyük yer kaplayan bir alan seç. Tek renkli masalarda [masa haritasını](https://kale-muhafizi-ar.onrender.com/masa.html) yatay A4 olarak yazdırıp masaya sabitleyebilirsin.
2. Ekranda sırasıyla uzak sol, uzak sağ, yakın sağ ve yakın sol köşeye dokun. İlk dokunuşta görüntü donar. Dördüncü köşeden sonra kamera, belirlediğin yüzeydeki ayrıntıları izler. Masa görünmezse kale gizlenir ve oyun durur. Yüzeyi tekrar gösterdiğinde oyun aynı yerden devam eder.
3. Masaya çıkmış bir düşman üzerinde başparmağınla işaret parmağını birleştir. Kenara doğru hızlı hareket ederken parmaklarını aç. İmlecin rengi sıkıştırmayı gösterir. Açık elle savurarak vurabilir, iki açık elle kalkan kurabilirsin.
4. Dokunmatik kontrol her iki modda da kullanılabilir. Düşmanı kenara sürükle ve hızla bırak. Dev tutulamaz. Ona art arda dokun, elinle savur veya başka düşmanları üzerine fırlat.
5. Şok dalgası 25 enerjiyle masadaki serbest düşmanlara vurur ve iki saniye kalkan sağlar. Beş saniyede yenilenir.

Kamera veya el takibi yoksa **Kamerasız oyna** seçeneği aynı mücadeleyi sunar. El modeli yalnızca kamera açıldığında aynı siteden yüklenir. Görüntüler cihazda işlenir. Ana menüye dönüş kamera akışını durdurur. Rekor yalnızca bu tarayıcıda saklanır.

## Masa takibi

OpenCV.js ayrı bir iş parçacığında, seçilen yüzeydeki noktaları kareler arasında optik akışla izler. Dönüşümü RANSAC ile kestirir, her kareyi ilk referanstaki görüntü parçalarıyla doğrular. Eşleşme kesilince ORB ile aynı yüzeyi arar. İki doğrulanmış kareden sonra oyunu sürdürür. Kamera ve dokunma koordinatları aynı yüzey dönüşümünden hesaplanır. Referans bellekte tutulur ve ana menüye dönünce silinir.

Bu yöntem düz bir yüzeyi görsel olarak takip eder. Kamera görüşü dışındaki odanın üç boyutlu haritasını oluşturmaz. Çok eğik açı, hızlı hareket, parlama, bulanıklık veya yüzeyin örtülmesi takibi kesebilir. Önce masayı ilk seçtiğin açıdan göster. Gerekirse **Alanı yeniden seç** ile ilerlemeyi koruyarak yeni bir referans oluştur. Baskılı haritayı oynatırsan alan da onunla hareket eder.

## Mücadele

- Koşucular ikinci, ağır birlikler üçüncü dalgada katılır. Beşinci dalganın sonunda Dev'i yenmek zafer getirir. Ardından istersen sonsuz modda devam et. Her beşinci dalgada yeni bir Dev gelir.
- İlk dört dalga sonunda sur dayanıklılığı, şok dalgası hasarı veya enerji yenilenmesi arasından birini güçlendir. Geliştirmeler o oyun boyunca geçerlidir.
- Hasarsız dalgada bonus %50 artar. Her dalga sonunda kale en fazla 12 can onarır. 2,2 saniye içindeki ardışık yenilgiler kombo çarpanını 3 kata kadar çıkarır.
- Duraklatmak için sağ üstteki düğmeyi veya Esc tuşunu kullan. Ses ana menüden ve duraklatma ekranından değiştirilebilir.

## Geliştirme ve doğrulama

Node.js 24 ile `npm ci`, ardından `npm run dev`. Kamera için HTTPS veya localhost gerekir. `npm run build` ile oluşan `dist` dizini Three.js, Rapier, OpenCV.js ve MediaPipe Hands varlıklarını içerir. Render ana dalı statik site olarak yayımlar.

- `npm test` oyun kuralları, fizik, kayıt, kalibrasyon ve geliştirmeleri sınar.
- `npm run build`, `npx playwright install chromium`, ardından `npm run test:browser` üretim paketini Chromium ile sınar. Kurulu Chromium için CHROMIUM_PATH değişkeni kullanılabilir.
- Tarayıcı testi hareketli sanal kamerayla yüzeyin kaybolması, fayans zeminin reddi, farklı açıdan geri dönüş ve skor korumasını sınar. Ayrıca baskı haritasının ölçek ve perspektif değişimleriyle eşleşmesini doğrular. Oyun testlerinde bazı dalgalar hızlandırılır. Fiziksel Android ve iOS cihazlarda arka kamera, parmak algılama, gecikme ve ışık koşulları ayrıca kontrol edilmelidir.

İlk aktarım [Hafize PR #1151](https://github.com/umitalgan061-sudo/hafize/pull/1151) üzerinden yapılmıştır. Kaynak commit `69ce839c1e44d7d044d7d382730737ebc7a45014`.
