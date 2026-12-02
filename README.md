# Kale Muhafızı AR

Bağımsız kamera tabanlı masa üstü kale savunma oyunu.

Kaynak: [Hafize PR #1151](https://github.com/umitalgan061-sudo/hafize/pull/1151), kaynak commit `69ce839c1e44d7d044d7d382730737ebc7a45014`. Özgün commit geçmişi eski depoda korunur. Yeni depo, yalnızca oyun dosyalarının taşınması için oluşturulmuştur.

## Çalıştırma

`npm install`, `npm run dev`. Kamera için HTTPS veya localhost gerekir. `npm test` fizik ve oyun testlerini çalıştırır; `npm run build` statik dağıtım üretir. Gerçek cihaz ve el takip testi henüz tamamlanmamıştır.

## Oynanış

- **Düşmanlar:** piyade, koşucu (2. dalgadan), tank (3. dalgadan). Canları dalgayla artar.
- **Dev (boss):** her 5. dalganın sonunda gelir. Tutulamaz; üstüne düşman fırlatarak veya açık elle savurarak yıpratılır. Üstte kendi can çubuğu vardır.
- **Kombo:** 2,2 saniye içinde art arda düşürülen düşmanlar puanı 3 katına kadar artırır.
- **Kusursuz dalga:** kale hiç hasar almazsa dalga bonusu %50 artar. Her dalga sonunda kale 12 can onarılır.
- **Rekor:** en yüksek skor cihazda saklanır; oyun sonu ekranı rekoru, yenilen düşmanı, en iyi komboyu ve kusursuz dalga sayısını gösterir.

`npm run test:browser` mobil görünümde kamera, kalibrasyon, el modeli, dev dalgası, kombo, efektler ve rekor akışını gerçek tarayıcıda doğrular.
