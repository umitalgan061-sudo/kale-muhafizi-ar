# Kale Muhafızı AR

[Oyunu aç](https://kale-muhafizi-ar.onrender.com/) · Türkçe, mobil tarayıcıda çalışan 3B kale savunma oyunu.

## Masada oyna

1. WebGL 2 destekleyen güncel bir tarayıcıda **Kamerayla oyna** seçeneğini aç ve kamera izni ver. İyi aydınlatılmış, düz, desenli ve ekranda büyük yer kaplayan bir alan seç. Tek renkli masalarda [masa haritasını](https://kale-muhafizi-ar.onrender.com/masa.html) yatay A4 olarak yazdırıp masaya sabitleyebilirsin.
2. Ekranda sırasıyla uzak sol, uzak sağ, yakın sağ ve yakın sol köşeye dokun. Varsayılan canlı taramada görüntü donmaz; tamamen görünen dörtgen bir sınır algılandığında öneri gösterilir ve istersen onaylayabilirsin. Aksi halde  aynı yüzey üzerinde telefonu hareket ettirerek köşeleri ayrı karelerde seçebilirsin. Önceden taranan desenli alanla örtüşme gerekir. Hatalı bir köşeyi **Geri al** ile düzeltebilirsin. **Tek kare modu** eski uyumluluk seçeneğidir. Dördüncü köşeden sonra kamera, belirlediğin yüzeydeki ayrıntıları izler. Masa görünmezse kale gizlenir ve oyun durur. Yüzeyi tekrar gösterdiğinde oyun aynı yerden devam eder.
3. Masaya çıkmış bir düşman üzerinde başparmağınla işaret parmağını birleştir. Kenara doğru hızlı hareket ederken parmaklarını aç. İmlecin rengi sıkıştırmayı gösterir. Açık elle savurarak vurabilir, iki açık elle kalkan kurabilirsin.
4. Dokunmatik kontrol her iki modda da kullanılabilir. Düşmanı kenara sürükle ve hızla bırak. Dev tutulamaz. Ona art arda dokun, elinle savur veya başka düşmanları üzerine fırlat.
5. Şok dalgası 25 enerjiyle masadaki serbest düşmanlara vurur ve iki saniye kalkan sağlar. Beş saniyede yenilenir.

Kamera veya el takibi yoksa **Kamerasız oyna** seçeneği aynı mücadeleyi sunar. El modeli yalnızca kamera açıldığında aynı siteden yüklenir. Görüntüler cihazda işlenir. Ana menüye dönüş kamera akışını durdurur. Rekor yalnızca bu tarayıcıda saklanır.

## Masa takibi

Yaklaştığında dört köşenin birden görünmesi gerekmez. Mini haritada açık yeşil bölge kameranın gördüğü alanı, altın simge kaleyi, kırmızı noktalar düşmanları gösterir. Kamera kalenin merkezini geçerse oyun bekler. Ok yönüne döndüğünde devam eder. Duraklatma menüsünden mini haritayı kapatabilir veya ilerlemeni koruyarak **Kamerasız devam et** seçeneğini kullanabilirsin.

Kale, seçilen alanın merkezinde durur. Kuleler görüntüden tahmin edilen yüzey düzlemine dik çizilir. Perspektif ve telefon açısı ekrandaki görünüşü değiştirir. İsabet alınca duvarlar kısa süre parlar.

OpenCV.js ayrı bir iş parçacığında, seçilen yüzeydeki noktaları kareler arasında optik akışla izler. Dönüşümü RANSAC ile kestirir, her kareyi ilk referanstaki görüntü parçalarıyla doğrular. Takip noktalarını 8 × 8 bölgeye dağıtır ve yalnızca kadrajdaki noktaları sınar. Eşleşme kesilince ORB ile üç farklı ölçekte aynı yüzeyi arar. El kameranın önüne geldiğinde görünür bölgedeki parlaklık farklarının ortancasını kullanarak pozlama değişimini dengeler. İki doğrulanmış kareden sonra oyunu sürdürür. Kamera ve dokunma koordinatları aynı yüzey dönüşümünden hesaplanır. Referans bellekte tutulur ve ana menüye dönünce silinir.

Bu yöntem düz bir yüzeyi görsel olarak takip eder. Kamera görüşü dışındaki odanın üç boyutlu haritasını oluşturmaz. Çok eğik açı, hızlı hareket, parlama, bulanıklık veya yüzeyin örtülmesi takibi kesebilir. Önce yüzeyin ayırt edici bir bölümünü göster, gerekirse biraz geri çekil. Gerekirse **Alanı yeniden seç** ile ilerlemeyi koruyarak yeni bir referans oluştur. Baskılı haritayı oynatırsan alan da onunla hareket eder.

## Saldırganlar

Ana menüden **Saldırganlar** ekranını aç. Oklarla veya üstteki listeden 44 karakteri incele. **Sınıfında ilk saldıran olsun** düğmesiyle sonraki oyun için her sınıftan bir karakter seçebilirsin. Modeli sürükleyerek döndür, **Yakınlaş** ile zırhını incele. Bu ekran kamera izni istemez.

18 piyade, 11 akıncı, 8 ağır birlik ve 7 Dev aynı dört sınıfın can, hasar ve hız kurallarını kullanır. Her sınıfta karakterler karışık sırayla, liste tükenene kadar tekrarlanmadan gelir. Tüm Devleri görmek için sonsuz modda devam edebilir veya sonraki oyun için istediğin Devi seçebilirsin.

Başlangıçta dört temel model indirilir. Oyun, sıradaki üç saldırganın modelini önceden ister. Galeri ve oyun aynı önbelleği paylaşır. Kullanımdaki modeller ve sıradaki saldırganlar korunarak eski modeller bellekten çıkarılır.

Aşağıdaki Mint modelleri [CC0](https://creativecommons.org/publicdomain/zero/1.0/) ile sunulmuştur. Oyun için geometri ve dokular küçültüldü, eklem ağırlıklarıyla 14 kemikli iskeletler eklendi. Meshopt ve WebP ile sıkıştırılan GLB dosyaları aynı siteden yüklenir. Hareketler oyun saatinden ve her askerin kendi durumundan hesaplanır. Dosya yüklenemezse basit karakterle oynamaya devam edebilirsin.

| Birlik | İlk dalga | Kaynak |
|---|---|---|
| Mızrakçı | 1 | [Medieval Turkish Warrior](https://mint.gg/free-3d-models/medieval-turkish-warrior) |
| Gece avcısı | 2 | [Dark Elf Warrior](https://mint.gg/free-3d-models/dark-elf-warrior) |
| Zırhlı şövalye | 3 | [Medieval Knight Character](https://mint.gg/free-3d-models/medieval-knight-character) |
| Demir Dev | 5 | [Armored Skeleton Knight](https://mint.gg/free-3d-models/armored-skeleton-knight) |
| Han muhafızı | 1 | [Ancient Chinese Warrior](https://mint.gg/free-3d-models/ancient-chinese-warrior) |
| Nil savaşçısı | 1 | [Ancient Egyptian Soldier](https://mint.gg/free-3d-models/ancient-egyptian-soldier) |
| Pers kılıç ustası | 1 | [Ancient Persian Warrior](https://mint.gg/free-3d-models/ancient-persian-warrior) |
| Çöl akıncısı | 1 | [Arabian Warrior Character](https://mint.gg/free-3d-models/arabian-warrior-character) |
| Kor hükümdarı | 5 | [Armored Demon Lord](https://mint.gg/free-3d-models/armored-demon-lord) |
| Gök şövalye | 3 | [Armored Fantasy Knight](https://mint.gg/free-3d-models/armored-fantasy-knight) |
| Obsidyen lordu | 5 | [Black Armored Knight](https://mint.gg/free-3d-models/black-armored-knight) |
| Gece ninjası | 2 | [Black Ninja Character](https://mint.gg/free-3d-models/black-ninja-character) |
| Orman büyücüsü | 1 | [Elf Mage Character](https://mint.gg/free-3d-models/elf-mage-character) |
| Cüce kral | 5 | [Fantasy Dwarf King](https://mint.gg/free-3d-models/fantasy-dwarf-king) |
| Kuzeyli bey | 3 | [Fantasy Warrior Character](https://mint.gg/free-3d-models/fantasy-warrior-character) |
| Zümrüt muhafız | 2 | [Female Elf Warrior](https://mint.gg/free-3d-models/female-elf-warrior) |
| Kızıl komutan | 3 | [Female Fantasy Warrior](https://mint.gg/free-3d-models/female-fantasy-warrior) |
| Sorguçlu şövalye | 3 | [Female Knight In Armor](https://mint.gg/free-3d-models/female-knight-in-armor) |
| Gölge ajanı | 2 | [Female Ninja Character](https://mint.gg/free-3d-models/female-ninja-character) |
| Yeşim samuray | 1 | [Female Samurai Warrior](https://mint.gg/free-3d-models/female-samurai-warrior) |
| Fiyort savaşçısı | 1 | [Female Viking Warrior](https://mint.gg/free-3d-models/female-viking-warrior) |
| Orman trolü | 5 | [Forest Troll](https://mint.gg/free-3d-models/forest-troll) |
| Goblin şaman | 1 | [Goblin Shaman](https://mint.gg/free-3d-models/goblin-shaman) |
| Raca muhafızı | 1 | [Indian Warrior With Sword](https://mint.gg/free-3d-models/indian-warrior-with-sword) |
| Masai mızrakçısı | 2 | [Maasai Warrior Character](https://mint.gg/free-3d-models/maasai-warrior-character) |
| Yeşil okçu | 1 | [Medieval Archer Character](https://mint.gg/free-3d-models/medieval-archer-character) |
| Kale nöbetçisi | 1 | [Medieval Town Guard](https://mint.gg/free-3d-models/medieval-town-guard) |
| Dağ devi | 5 | [Ogre Creature](https://mint.gg/free-3d-models/ogre-creature) |
| Gök bilgesi | 1 | [Old Wizard With Staff](https://mint.gg/free-3d-models/old-wizard-with-staff) |
| Yeniçeri | 1 | [Ottoman Janissary Soldier](https://mint.gg/free-3d-models/ottoman-janissary-soldier) |
| Gladyatör | 1 | [Roman Gladiator Character](https://mint.gg/free-3d-models/roman-gladiator-character) |
| Romalı lejyoner | 3 | [Roman Legionary Soldier](https://mint.gg/free-3d-models/roman-legionary-soldier) |
| Yaban izcisi | 2 | [Rpg Hero Character](https://mint.gg/free-3d-models/rpg-hero-character) |
| Kızıl samuray | 3 | [Samurai Warrior Character](https://mint.gg/free-3d-models/samurai-warrior-character) |
| Kemik okçu | 2 | [Skeleton Archer](https://mint.gg/free-3d-models/skeleton-archer) |
| Ayaz büyücüsü | 1 | [Skeleton Mage Character](https://mint.gg/free-3d-models/skeleton-mage-character) |
| Hayalet korsan | 2 | [Skeleton Pirate](https://mint.gg/free-3d-models/skeleton-pirate) |
| Spartalı hoplit | 3 | [Spartan Hoplite Warrior](https://mint.gg/free-3d-models/spartan-hoplite-warrior) |
| Vampir avcısı | 2 | [Vampire Hunter](https://mint.gg/free-3d-models/vampire-hunter) |
| Gezgin ronin | 2 | [Wandering Ronin Samurai](https://mint.gg/free-3d-models/wandering-ronin-samurai) |
| Kurt adam | 2 | [Werewolf Creature](https://mint.gg/free-3d-models/werewolf-creature) |
| Mor çırak | 1 | [Wizard Apprentice Character](https://mint.gg/free-3d-models/wizard-apprentice-character) |
| Zulu savaşçısı | 1 | [Zulu Warrior Character](https://mint.gg/free-3d-models/zulu-warrior-character) |
| Gece kontesi | 5 | [Female Vampire Character](https://mint.gg/free-3d-models/female-vampire-character) |

## Mücadele

- İlk dalgada 8 piyade yaklaşık 2 saniye arayla gelir. Son düşman yenilince dalga sonucu görünür. Güçlendirme seçenekleri 2,5 saniye sonra açılır. Oyun durduğunda veya masa kaybolduğunda bu süre de durur.

- Akıncılar ikinci, ağır birlikler üçüncü dalgada katılır. Beşinci dalganın sonunda Dev'i yenmek zafer getirir. Ardından istersen sonsuz modda devam et. Her beşinci dalgada yeni bir Dev gelir.
- İlk dört dalga sonunda sur dayanıklılığı, şok dalgası hasarı veya enerji yenilenmesi arasından birini güçlendir. Geliştirmeler o oyun boyunca geçerlidir.
- Hasarsız dalgada bonus %50 artar. Her dalga sonunda kale en fazla 12 can onarır. 2,2 saniye içindeki ardışık yenilgiler kombo çarpanını 3 kata kadar çıkarır.
- Duraklatmak için sağ üstteki düğmeyi veya Esc tuşunu kullan. Ses ana menüden ve duraklatma ekranından değiştirilebilir.

## Geliştirme ve doğrulama

Node.js 24 ile `npm ci`, ardından `npm run dev`. Kamera için HTTPS veya localhost gerekir. `npm run build` ile oluşan `dist` dizini Three.js, Rapier, OpenCV.js ve MediaPipe Hands varlıklarını içerir. Render ana dalı statik site olarak yayımlar.

- `npm test` oyun kuralları, fizik, kayıt, kalibrasyon ve geliştirmeleri sınar.
- `npm run build`, `npx playwright install chromium`, ardından `npm run test:browser` üretim paketini Chromium ile sınar. Kurulu Chromium için CHROMIUM_PATH değişkeni kullanılabilir.
- Tarayıcı testi hareketli sanal kamerayla yüzeyin kaybolması, fayans zeminin reddi, farklı açıdan geri dönüş ve skor korumasını sınar. Baskı haritası testinde 4,5 kat büyütme, kısmi örtülme, parlaklık değişimi, merkez kadraj dışındayken takip ve farklı açılardan geri dönüş sınanır. Bu değerler sanal görüntüye aittir. Oyun testlerinde bazı dalgalar hızlandırılır. Fiziksel Android ve iOS cihazlarda arka kamera, parmak algılama, gecikme ve ışık koşulları ayrıca kontrol edilmelidir.

İlk aktarım [Hafize PR #1151](https://github.com/umitalgan061-sudo/hafize/pull/1151) üzerinden yapılmıştır. Kaynak commit `69ce839c1e44d7d044d7d382730737ebc7a45014`.

## Deneysel WebXR
Destekleyen cihazlarda ana menüde WebXR ile oyna seçeneği belirir. 75 × 50 cm veya daha geniş yatay bir masa seç; yeşil halka sabitlenince Bu noktaya kur düğmesine bas. Dokunarak oyna. WebXR destekliyse gerçek anchor, değilse oturuma ait yerel koordinat sabitlemesi kullanılır. Oturum kapanınca yeniden yerleştirmen gerekir. Fiziksel masa kimliği ve boyutları doğrulanmaz. WebXR açılamazsa Kamerayla oyna seçeneği aynen kullanılabilir. Fiziksel telefon doğrulaması henüz yapılmadı.

### WebXR dört köşe taraması
Desteklenen cihazlarda WebXR modunda telefonu farklı köşelere yöneltip her köşeyi sırayla seç. Köşeler metre cinsinden XR oturum koordinatlarında birikir; güvenilir dikdörtgen oluşturulunca oyun alanı ölçülere göre ayarlanır. Küçük sabit alan için hızlı yerleştirme seçeneği de vardır. Masa kimliği veya tamamının algılanması garanti değildir. Fiziksel cihaz testleri gereklidir.
