# PRD Survive The-mid: Vehicle Survivor di Web

Draf v0.2 · Diperbarui 1 Januari 2027 · Nama game dan tema masih usulan

## 1. Ringkasan

Survive The-mid (slogan: “Berhenti berarti mati”) adalah game survivor roguelite 3D bergaya mid-poly / semi-realistis (aset Blender teroptimasi web). Pemain menyetir kendaraan bebas di hutan berkabut, menembaki gerombolan monster, mengumpulkan XP, naik level, lalu memasang senjata dan pertahanan baru. Menang jika bertahan sampai waktu habis.

| Aspek | Keputusan |
| --- | --- |
| Genre | Survivor roguelite dengan kendaraan |
| Referensi | 20 Minutes Till Dawn |
| Platform | Web, di PC dan HP (tanpa install) |
| Pemain | 1 (solo), lalu 2–4 online |
| Durasi | Mode 10, 15, dan 20 menit |
| Gaya visual | 3D mid-poly / semi-realistis (Blender, teroptimasi web + dukungan akselerasi GPU) |
| Progres | Mulai dari nol setiap permainan |

**Pembeda utama:** kendaraan punya bobot dan radius belok, bisa menabrak monster, dan nanti bisa diawaki bersama teman.

## 2. Pilar desain

1. **Menyetir itu senjata.** Posisi, manuver, dan tabrakan sama pentingnya dengan menembak.
2. **Setiap run beda.** Pemain bebas mencoba kombinasi senjata.
3. **Cepat dimainkan.** Buka link, pilih kendaraan, langsung main.
4. **Ringan.** Harus lancar di HP kelas menengah.

Di luar cakupan versi 1: PvP, upgrade permanen, aplikasi native, mabar satu layar, dan mode cerita.

## 3. Alur permainan

1. Menu utama: Solo atau Mabar.
2. Pilih durasi, **tingkat kesulitan (`Mudah / Normal / Sulit`)**, dan kendaraan.
3. Berkendara, menembak, dan mengambil orb XP.
4. Naik level: pilih 1 dari 3 upgrade.
5. Hadapi mini boss, lalu boss di menit terakhir.
6. Layar hasil: waktu bertahan, jumlah monster, level, dan build yang dipakai.
7. Main lagi dari level 1.

Kalah jika HP kendaraan habis. Menang jika masih hidup saat waktu habis. Boss tidak wajib dibunuh, tetapi memberi skor bonus.

## 4. Kamera

- Kamera mengikuti kendaraan dari atas, sudut sekitar 65° dari permukaan tanah. Ini lebih tinggi daripada foto referensi.
- Arah kamera **tetap** (tidak ikut berputar saat kendaraan belok), supaya membidik tidak membingungkan.
- Kamera sedikit menjauh saat kendaraan ngebut, dan sedikit bergeser ke arah bidikan.
- Pohon yang menutupi kendaraan menjadi transparan.
- HP dimainkan dalam posisi landscape.

Di prototipe, bandingkan dengan kamera yang ikut berputar di belakang kendaraan seperti foto, lalu pilih yang paling nyaman.

## 5. Kontrol

Pemain cukup menunjuk arah. Kendaraan berbelok menuju arah itu sesuai radius beloknya.

| Aksi | PC | HP |
| --- | --- | --- |
| Menyetir | WASD | Joystick kiri |
| Membidik | Mouse | Joystick kanan |
| Menembak | Klik kiri | Dorong joystick kanan |
| Reload | R (otomatis saat peluru habis) | Tombol reload |
| Boost | Spasi | Tombol boost |
| Mode otomatis | T | Tombol Auto |

**Mode otomatis:** senjata membidik musuh terdekat, menembak, dan reload sendiri, sehingga pemain tinggal menyetir. Bisa dinyalakan atau dimatikan kapan saja. Usulan: bidik manual mendapat bonus damage 10% agar tetap menarik dipakai.

## 6. Kendaraan

Semua kendaraan terbuka sejak awal karena tidak ada progres permanen. Angka di bawah adalah nilai awal untuk diuji.

| Kendaraan | HP | Kecepatan | Ciri khas |
| --- | --- | --- | --- |
| Van | 100 | Sedang | Magnet XP 25% lebih luas |
| Pikap | 80 | Cepat | Boost terisi 30% lebih cepat |
| Truk | 150 | Lambat | Damage tabrakan 2 kali lipat |

**Tabrakan:** monster kecil terpental dan terluka jika ditabrak saat cukup cepat. Monster besar menahan laju kendaraan. Diam di tempat berbahaya karena monster akan mengepung.

## 7. Senjata dan upgrade

Satu build berisi 1 senjata utama, maksimal 4 senjata otomatis, dan maksimal 4 modul pasif. Setiap item bisa naik sampai level 5.

**Senjata utama (dipilih di awal, bisa dibidik manual)**

| Senjata | Gaya |
| --- | --- |
| Senapan mesin | Tembakan cepat, serba bisa |
| Shotgun | Menyebar, kuat di jarak dekat |
| Pelontar api | Membakar area di depan bidikan |
| Harpun | Lambat, menembus banyak musuh |
| Panah bambu | Tiga anak panah sekaligus, jarak menengah |
| Meriam petasan | Peluru meledak, kuat melawan kerumunan |
| Senapan paku | Paku memperlambat musuh |
| Semprotan air kembang | Gelombang yang mendorong musuh |

**Senjata otomatis (didapat saat naik level)**

| Senjata | Efek |
| --- | --- |
| Gergaji samping | Melukai musuh yang menempel |
| Turret atap | Menembak musuh terdekat |
| Ranjau belakang | Menjebak pengejar |
| Kumparan petir | Sambaran yang merambat |
| Drone lampu | Cahaya yang memperlambat musuh |
| Knalpot api | Meninggalkan jejak api |
| Obor keliling | Obor berputar mengitari kendaraan |
| Kentongan | Gelombang suara yang membatalkan serangan musuh |
| Jaring | Menahan sekelompok musuh |
| Molotov | Melempar kolam api secara acak |
| Klakson gelegar | Mendorong musuh ke segala arah |
| Cambuk rantai | Menyapu sisi kiri dan kanan bergantian |
| Pelontar bambu runcing | Menusuk musuh dalam garis lurus |
| Taburan garam | Lingkaran di tanah yang melukai dan memperlambat |

**Modul pasif**

| Kelompok | Modul dan efek |
| --- | --- |
| Pertahanan | Pelat baja (kurangi damage), bumper duri (damage tabrakan), perisai energi (tahan 1 serangan), bengkel darurat (regen HP), kaca berlapis (tahan serangan jarak jauh), pagar listrik (menyetrum yang menempel), jimat pelindung (bangkit sekali) |
| Mesin | Mesin turbo (kecepatan), ban lumpur (belokan tajam), nitro (boost lebih kuat), radiator (boost lebih lama), suspensi (tabrakan tidak memperlambat) |
| Utilitas | Magnet (jangkauan XP), magasin besar (peluru), pengokang cepat (reload), aki besar (senjata otomatis lebih sering), teropong (jangkauan tembak), gantungan hoki (peluang item langka) |

**Tingkat item:** level 1 membuka item, level 2 sampai 4 menambah damage, jumlah, area, atau kecepatan, dan level 5 memberi efek khusus. Item punya kelangkaan Biasa, Langka, dan Pusaka (hasil evolusi). Setiap senjata yang dipasang **terlihat di badan kendaraan**.

**Kombo evolusi:** jika senjata sudah level 5 dan modul pasangannya dimiliki, muncul pilihan evolusi.

| Bahan | Hasil |
| --- | --- |
| Gergaji samping + bumper duri | Penggiling: gergaji mengelilingi kendaraan |
| Knalpot api + mesin turbo | Jalur Neraka: jejak api lebar saat boost |
| Kumparan petir + perisai energi | Kubah Petir: perisai meledakkan listrik saat pecah |
| Turret atap + magasin besar | Turret Kembar: dua laras, tanpa reload |
| Ranjau belakang + magnet | Pusaran Ranjau: menarik musuh lalu meledak |
| Obor keliling + radiator | Cincin Api: lingkaran api penuh |
| Kentongan + aki besar | Gema Desa: gelombang seluas layar |
| Jaring + pagar listrik | Jala Setrum: musuh terjaring dan tersetrum |
| Shotgun + bumper duri | Moncong Badak: menembak otomatis saat menabrak |
| Meriam petasan + pengokang cepat | Petasan Renteng: ledakan beruntun |
| Harpun + suspensi | Tombak Rantai: menyeret barisan musuh |
| Semprotan air kembang + jimat pelindung | Air Tujuh Sumur: gelombang yang memulihkan HP |

## 8. XP dan level

- Monster yang mati menjatuhkan orb XP. Kendaraan mengambilnya dalam radius magnet.
- Orb yang berdekatan digabung agar game tetap ringan.
- XP untuk naik dari level L ke L+1 adalah 10 + 5 × (L − 1). Untuk mencapai level 30 butuh total 2.320 XP.
- Target awal di mode 20 menit: level 30. Pengali XP mode 15 menit 1,25 dan mode 10 menit 1,6, lalu disesuaikan lewat uji main.
- Saat naik level di solo, game berhenti sampai pemain memilih.
- Tersedia 2 kali acak ulang pilihan per permainan.

## 9. Tema dan monster

**Usulan: hutan mistis Nusantara di malam berkabut.** Tema ini mudah dikenali, berbeda dari game survivor lain, dan kabutnya membantu performa karena objek jauh tidak perlu digambar. Alternatif: hutan mutan pasca-kiamat atau zombie.

| Monster | Perilaku | Muncul di menit | Gelombang konten |
| --- | --- | --- | --- |
| Tuyul | Kecil, cepat, bergerombol | 0 | 1 |
| Pocong | Melompat mendekat | 2 | 1 |
| Suster ngesot | Merayap rendah, sulit terlihat | 3 | 2 |
| Jerangkong | Bangkit sekali setelah hancur | 4 | 2 |
| Leak | Terbang melewati rintangan | 5 | 2 |
| Babi ngepet | Menyeruduk lurus setelah ancang-ancang | 6 | 2 |
| Banaspati | Bola api yang meledak saat dekat | 7 | 2 |
| Kuntilanak | Menyerang jauh dengan teriakan | 8 | 2 |
| Kuyang | Mencuri orb XP lalu kabur | 9 | 3 |
| Sundel bolong | Menghilang lalu muncul di belakang | 10 | 3 |
| Genderuwo | Besar, tebal, menghadang jalan | 11 | 1 |
| Siluman ular | Muncul dari dalam lumpur | 12 | 3 |
| Wewe gombel | Memanggil tuyul | 14 | 3 |
| Jelangkung | Menyembuhkan monster di sekitarnya | 16 | 3 |

**Monster elite:** monster biasa yang lebih besar dan bercahaya, dengan satu sifat acak: lebih cepat, berperisai, meledak saat mati, atau memecah jadi dua. Selalu menjatuhkan orb besar.

| Boss | Serangan khas | Gelombang konten |
| --- | --- | --- |
| Raja Genderuwo | Hentakan tanah melingkar | 1 |
| Ratu Kuntilanak | Teriakan kerucut dan bayangan tiruan | 2 |
| Banaspati Agung | Hujan bola api | 3 |
| Ular Raksasa | Tubuhnya mengurung kendaraan | 3 |
| Buto Ijo (boss akhir) | Ayunan gada dan lemparan batu | 2 |

Waktu di atas untuk mode 20 menit dan dimampatkan secara proporsional di mode lebih pendek. Mini boss muncul setiap 5 menit dan menjatuhkan peti berisi upgrade. Kepadatan monster naik bertahap, dengan jeda pendek setelah mini boss. Setiap serangan berbahaya diberi tanda area sebelum mengenai.

Konten dibuat bertahap: gelombang 1 untuk versi mini, gelombang 2 untuk solo lengkap, dan gelombang 3 setelah game terbukti seru.

## 10. Peta

- Peta luas tanpa batas, disusun dari potongan (chunk) yang dimuat di sekitar pemain.
- Rintangan: pohon, batu, pagar makam. Lumpur memperlambat.
- Titik menarik: peti suplai, pos ronda untuk memulihkan HP, dan altar yang memberi upgrade langka tetapi memanggil gerombolan.
- Panah di tepi layar menunjukkan peti, boss, dan teman.

## 11. Mabar online (maksimal 4)

Pemain membuat room, membagikan kode atau link, lalu teman bergabung. Tidak perlu akun, cukup isi nama.

### Mode A: Konvoi (dibuat lebih dulu)

- Setiap pemain punya kendaraan sendiri.
- XP dibagi bersama, tetapi setiap pemain memilih upgrade sendiri.
- Saat tim naik level, game berhenti maksimal 15 detik. Jika tidak memilih, dipilih otomatis.
- Kendaraan yang hancur bisa dihidupkan lagi jika teman diam di dekatnya selama 3 detik. Kalah jika semua hancur.
- Jumlah dan HP monster menyesuaikan jumlah pemain.

### Mode B: Satu Kendaraan (menyusul)

- Satu pemain menyetir, 1–3 pemain lain memegang senjata di posisi berbeda (atap, samping, belakang).
- Level dan HP kendaraan dipakai bersama. Upgrade senjata dipilih pemegang posisinya, dan upgrade mesin atau pertahanan dipilih pengemudi.
- Posisi kosong dijalankan otomatis.

### Koneksi putus

Pemain punya 60 detik untuk bergabung kembali. Selama itu kendaraannya atau posisinya dijalankan otomatis dan tidak bisa hancur.

## 12. Tampilan dan suara

**Layar saat bermain:** bar HP, bar XP dan level, timer, jumlah peluru, ikon build, tombol Auto, dan status teman.

**Layar lain:** menu utama, lobi room, pilih durasi dan kendaraan, pilih upgrade, jeda, hasil, pengaturan (suara, kualitas grafis, ukuran joystick), serta pemberitahuan/panduan singkat aktivasi **akselerasi GPU (Graphics/Hardware Acceleration)** di Chrome/browser bila belum aktif.

**Visual:** 3D detail/mid-poly (tidak terbatas *low-poly*) dengan satu palet warna bersama, material PBR hemat, latar gelap kebiruan, orb XP dan serangan musuh berwarna terang agar mudah terbaca.

**Suara:** mesin, tembakan, tabrakan, suara khas tiap monster sebagai peringatan, dan musik yang makin tegang mendekati akhir.

**Aset:** kendaraan, monster Nusantara, dan properti alam dibuat/dirapikan di **Blender 5.3** (terhubung lewat MCP `blender-mcp`) lalu diekspor sebagai `.glb` teroptimasi (*mesh quantization*/kompresi) ke Three.js; paket CC0 opsional sebagai pelengkap. Selama Tahap 0 prototipe teknis tetap memakai bentuk sederhana agar iterasi cepat.

## 13. Teknologi

| Bagian | Usulan |
| --- | --- |
| Grafis | Three.js |
| Bahasa dan build | TypeScript, Vite |
| Server mabar | Node.js dengan Colyseus |
| Tumbukan | Lingkaran sederhana dengan spatial grid, tanpa mesin fisika penuh |
| Hosting | Hosting statis untuk game, server kecil untuk mabar |

**Aturan sejak hari pertama agar mabar tidak perlu tulis ulang:**

1. Logika permainan dipisah dari tampilan, sehingga bisa dijalankan di server.
2. Input pemain diperlakukan sebagai perintah, bukan langsung mengubah posisi.
3. Kode tidak mengasumsikan hanya ada satu kendaraan.
4. Angka senjata, monster, dan gelombang disimpan di file data.
5. Saat mabar, server yang menentukan posisi monster, damage, dan XP.

## 14. Target performa

| Ukuran | Target |
| --- | --- |
| Frame rate PC | 60 FPS |
| Frame rate HP menengah | Minimal 30 FPS |
| Monster bersamaan | 200 di HP, 400 di PC |
| Unduhan awal | Di bawah 15 MB |
| Draw call | Di bawah 100 |
| Segitiga per monster biasa | ~1.000–3.000 (LOD 2 tingkat, instanced) |

Teknik utama: instancing untuk monster dan orb, animasi sederhana lewat shader, object pooling untuk peluru, bayangan bulat palsu, dan pilihan kualitas grafis. Batas monster di mabar mengikuti perangkat yang paling lemah (200), agar semua pemain menghadapi musuh yang sama. Server hanya mengirim data yang ringkas dan monster di sekitar pemain. Sertakan deteksi *software renderer* WebGL (mis. SwiftShader) dan pemberitahuan kepada pemain untuk mengaktifkan **akselerasi GPU** di pengaturan Chrome/browser agar performa tetap mulus.

## 15. Tahapan pengerjaan

| Tahap | Isi | Dianggap selesai jika |
| --- | --- | --- |
| 0. Prototipe | Menyetir, membidik, kamera, 1 monster | Kontrol enak di PC dan HP; 200 monster mencapai target FPS |
| 1. Versi mini solo | Van, 1 senjata utama, 3 senjata otomatis, 3 monster, level up, mode 10 menit | Satu permainan bisa dimainkan dari awal sampai menang atau kalah |
| 2. Solo lengkap | Semua kendaraan, senjata, monster, evolusi, boss, mode 15 dan 20 menit | Orang lain mencoba dan mau main lagi |
| 3. Mabar Konvoi | Room, sinkronisasi, revive, reconnect | 4 pemain menyelesaikan 20 menit tanpa desync yang mengganggu |
| 4. Satu Kendaraan | Posisi pengemudi dan penembak | 2–4 pemain nyaman memainkannya |

Uji teknis kecil untuk mabar (2 kendaraan bergerak di browser berbeda) sebaiknya dilakukan sebelum tahap 2.

## 16. Risiko

| Risiko | Penanganan |
| --- | --- |
| HP lemot karena banyak monster | Uji performa di HP asli sejak tahap 0 |
| Membidik sambil menyetir terasa sulit di HP | Mode otomatis, dan uji ukuran serta posisi joystick |
| Mabar lag atau desync | Server penentu, data ringkas, interpolasi gerak |
| Cakupan terlalu besar | Selesaikan solo dulu; Mode B paling akhir |
| Biaya server naik | Mulai dengan server kecil, batasi jumlah room |

## 17. Pertanyaan terbuka

- Apakah tema mistis Nusantara dan nama Survive The-mid disetujui?
- Gratis penuh, ada iklan, atau ada donasi?
- Bahasa game: Indonesia saja, atau Indonesia dan Inggris?
- Ada budget untuk aset, server, dan pemakaian agent AI?

## 18. Cara kerja dengan agent AI

Game ini dikerjakan oleh satu orang bersama agent AI. Agent menulis kode, sedangkan kamu memberi arahan, mencoba hasilnya, dan memutuskan apa yang sudah enak dimainkan.

**Aturan kerja**

1. Simpan PRD ini di folder proyek sebagai `PRD.md`, dan minta agent membacanya sebelum bekerja.
2. Beri satu tugas kecil per sesi, dengan cara mengecek hasilnya.
3. Coba sendiri di PC dan HP asli sebelum lanjut.
4. Simpan dengan Git setiap kali satu tugas berhasil, agar mudah kembali jika rusak.
5. Minta agent mencatat keputusan dan progres di `CATATAN.md`, supaya sesi berikutnya tidak mulai dari nol.

**Urutan tugas tahap 0**

| No. | Tugas | Cara mengecek |
| --- | --- | --- |
| 1 | Siapkan proyek Vite, TypeScript, dan Three.js | Halaman terbuka di PC dan HP |
| 2 | Kendaraan kotak yang bisa disetir, dengan kamera atas | WASD dan joystick terasa enak |
| 3 | Bidik, tembak, reload, dan mode otomatis | Peluru mengarah sesuai bidikan |
| 4 | Satu monster yang mengejar dan bisa mati | HP monster dan kendaraan berkurang dengan benar |
| 5 | Uji 200 monster dengan penghitung FPS | Minimal 30 FPS di HP |

**Perintah pertama yang bisa langsung disalin**

```text
Baca PRD.md. Kita mengerjakan tahap 0, tugas nomor 1 saja.
Siapkan proyek Vite + TypeScript + Three.js.
Pisahkan folder logika game (simulation) dari tampilan (render).
Tampilkan lantai, satu kotak sebagai kendaraan, dan penghitung FPS.
Pastikan bisa dibuka dari HP di Wi-Fi yang sama, dan jelaskan caranya.
Sebelum menulis kode, jelaskan rencanamu dengan singkat.
```

## 19. Rasa bermain

Kualitas paling terasa dari respons game terhadap pemain, jadi bagian ini dikerjakan sebelum grafis.

- **Umpan balik pukulan:** monster berkedip, terpental, dan mengeluarkan partikel saat kena.
- **Bobot kendaraan:** badan miring saat belok, roda memantul, lampu rem menyala, dan lumpur terciprat.
- **Getaran layar:** dipakai untuk ledakan dan boss, bisa dikurangi atau dimatikan.
- **Hitstop (jeda mikro):** jeda/perlambatan sangat singkat (25–50 ms) khusus momen berdampak besar seperti tabrakan *boost* atau membunuh elite/boss (bukan setiap peluru agar tetap mulus).
- **Squash and stretch:** animasi elastis ringan saat monster melompat (mis. Pocong), terkena hantaman, atau saat suspensi kendaraan mendarat/menabrak.
- **Secondary motion:** ayunan susulan (*follow-through*) ringan pada antena, lentera, kain hantu, atau aksesori hero/boss.
- **Camera damping:** kamera mengikuti kendaraan secara halus (*exponential damping*), sudah diterapkan sejak Tahap 0.
- **Keterbacaan:** serangan musuh selalu berwarna terang dan tidak tertutup efek.
- **Peringatan suara:** tiap monster berbahaya punya suara khas sesuai arah datangnya.
- **Tutorial singkat:** 60 detik pertama mengajarkan setir, tembak, dan upgrade.
- **Aksesibilitas:** ukuran tombol dan teks bisa diatur, kedipan bisa dikurangi.
- **Uji main:** catat menit kematian dan upgrade yang paling sering dipilih, lalu seimbangkan.

## 20. Teknik grafis

Gaya visual memakai model 3D Blender yang lebih detail (mid-poly/semi-realistis, tidak terbatas *low-poly*), dipadukan dengan pencahayaan, material PBR hemat, warna, kabut, serta efek. Game menyediakan pemberitahuan untuk mengaktifkan akselerasi GPU di Chrome bila terdeteksi belum aktif, serta pengaturan Rendah, Sedang, dan Tinggi (turun otomatis jika FPS di bawah 30).

| Teknik | Keputusan | Penerapan hemat |
| --- | --- | --- |
| **Dipakai (Prioritas Tinggi)** | | |
| Tone mapping (ACES) | Pakai, sejak awal | Sudah tersedia di Three.js untuk menormalkan kontras HDR |
| Color grading | Pakai (Sedang–Tinggi) | Pengaturan keseimbangan warna & pergeseran *mood* saat boss/akhir run (panel *tuning* opsional) |
| HDR lighting (IBL) | Pakai (hemat) | *Environment map* 360° kecil (512 px) untuk suasana malam & pantulan logam + *mood shift* |
| Emissive bloom | Pakai (Sedang–Tinggi) | Bloom selektif resolusi setengah agar mata monster, orb XP, petir, dan obor berpendar lembut |
| Fresnel rim light | Pakai | Sorotan tepi (*rim highlight*) agar kendaraan & monster terpisah jelas dari latar hutan gelap |
| Soft shadows | Pakai (Sedang–Tinggi) | Kendaraan & pohon besar; monster tetap memakai *blob shadow* bulat |
| Ambient occlusion | Pakai | *Baked vertex-color AO* di model Blender + *contact AO* ringan di tanah |
| PBR materials | Pakai | Peta metalness/roughness terpadu hemat untuk bodi kendaraan, batu, dan lumpur |
| Normal maps | Pakai, hemat | Detail tonjolan permukaan tanah dan kendaraan (tekstur bersama) |
| Procedural noise | Pakai | Memecah pengulangan lantai tanah, variasi lumpur, dan sebaran vegetasi |
| Decals | Pakai (pooled) | Jejak ban di lumpur, bekas ledakan meriam petasan, dan lingkaran garam |
| GPU instancing | Pakai, sejak awal | Monster, orb XP, peluru, rumput, dan pepohonan berjumlah banyak |
| GPU particles | Pakai (batas jumlah) | Kunang-kunang (*fireflies*), percikan peluru, cipratan lumpur, dan bara api obor |
| Vertex animation | Pakai | Goyang angin ringan pada daun/rumput/pohon dan kibaran kain hantu lewat shader |
| Volumetric fog | Ditiru (hemat) | Kabut ketinggian + lapisan kabut transparan + sorot kerucut lampu depan kendaraan (*headlight cones*) |
| **Opsional / Preset Tinggi Saja** | | |
| Subsurface scattering | Ditiru (Tinggi) | Cahaya tembus/wrap lembut pada kain hantu (kuntilanak/pocong) & daun |
| Global illumination | Ditiru (Tinggi) | Cahaya pantul lokal hangat/biru di sekitar obor, pos ronda, & petir (tanpa *ray tracing*) |
| 3D AI models (mis. Tripo) | Opsional (perlu kurasi) | Opsi peningkat model hero/monster/boss; **wajib** *retopo*/optimasi di Blender 5.3 agar tetap < 15 MB |
| Depth of field | Opsional (mati saat main) | Bisa dipakai tipis saat menu utama atau modal *level-up*, dimatikan di gameplay padat |
| Planar reflections | Diganti (hemat) | Terlalu berat di HP; diganti pantulan IBL + *roughness* rendah pada genangan `Mud_Puddle` |
| Displacement map | Terbatas (Tinggi saja) | Gundukan tanah ringan di dekat pemain |
| Motion blur | Opsional (mati bawaan) | Saat *boost* cukup memakai garis kecepatan |
| **Tidak Dipakai (Tidak Relevan)** | | |
| Gerstner waves | Tidak dipakai | Tema hutan mistis, tidak ada lautan/ombak |
| Caustics | Tidak dipakai | Tidak ada perairan dangkal bawah air |
| Coyote time | Tidak dipakai | Mekanik lompat platformer tepi tebing, tidak relevan untuk kendaraan *top-down* |
| Sand simulation | Diganti | Jejak ban di lumpur lewat *decals*/tekstur, tanpa simulasi butiran |

## 21. Teknik optimasi

| Teknik | Penerapan |
| --- | --- |
| Object pooling | Peluru, monster, orb, dan partikel dipakai ulang |
| Draw call batching | InstancedMesh atau BatchedMesh dengan material bersama |
| Frustum culling | Bawaan Three.js; instance dikelompokkan per chunk agar efektif |
| Procedural generation | Peta dibuat dari seed; saat mabar semua pemain memakai seed yang sama |
| Light baking | Bayangan sudut (ambient occlusion) disimpan di warna vertex tiap objek |
| Mesh quantization | Model glTF diperkecil sebelum diunggah |
| Trim sheets | Satu tekstur dipakai banyak objek |
| Tree shaking | Vite membuang kode JavaScript yang tidak terpakai |
| Audio synthesis | Suara mesin dan tembakan dibuat dengan Web Audio |
| Level of detail | 2 tingkat untuk pohon dan monster, jika uji performa membutuhkannya |
| Billboard impostors | Ditunda; kurang berguna untuk kamera dari atas |
| Occlusion culling | Ditunda; dari atas jarang ada objek yang tertutup penuh |

**Urutan pengerjaan:** pooling dan instancing sejak tahap 0, rasa bermain di tahap 1, lalu teknik grafis satu per satu di tahap 2 sambil mengukur FPS di HP.