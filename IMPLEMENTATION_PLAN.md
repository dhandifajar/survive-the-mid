# IMPLEMENTATION_PLAN.md — Peta Kerja Survive The-mid

Checklist pengerjaan bertahap dari Tahap 0 hingga Tahap 4. Kerjakan berurutan dan uji di PC serta HP asli sebelum lanjut ke tugas berikutnya.

---

## Tahap 0: Prototipe Teknis & Performa
**Syarat selesai:** Kontrol enak di PC & HP; 200 monster mencapai minimal 30 FPS di HP menengah.

* [x] **0.1 Setup proyek:** Inisialisasi Vite + TypeScript + Three.js, pisahkan folder `simulation/`, `render/`, `input/`, `data/`. Tampilkan lantai, satu kotak kendaraan, dan penghitung FPS. Pastikan bisa diakses dari HP via Wi-Fi lokal.
* [x] **0.2 Kendaraan & kamera:** Kendaraan kotak bisa disetir (WASD di PC, joystick kiri di HP) dengan radius belok dan boost. Kamera mengikuti dari atas (sudut ~65°, arah tetap).
* [x] **0.3 Uji variasi kamera:** Tambahkan opsi toggle cepat untuk membandingkan kamera arah tetap vs kamera ikut berputar di belakang kendaraan, lalu kunci pilihan terbaik.
* [x] **0.4 Bidik, tembak, & mode Auto:** Bidik manual (mouse / joystick kanan), tembak, reload, dan toggle mode Auto (membidik & menembak musuh terdekat). Gunakan *object pooling* untuk peluru.
* [x] **0.5 Satu monster & tumbukan:** Tambahkan 1 jenis monster (Tuyul) yang mengejar kendaraan menggunakan tumbukan lingkaran + *spatial grid*. HP monster dan kendaraan berkurang dengan benar.
* [x] **0.6 Uji stres 200 monster:** Render 200/400 monster bersamaan memakai `InstancedMesh` + *object pooling*. Ukur FPS di PC (target 60) dan HP asli (target ≥30), catat di `CATATAN.md`.

---

## Tahap 1: Versi Mini Solo (Playable Loop)
**Syarat selesai:** Satu permainan mode 10 menit bisa dimainkan utuh dari menu hingga menang/kalah.

* [x] **1.1 Data & kendaraan Van:** Pindahkan stat Van, 1 senjata utama (Senapan mesin), dan 3 senjata otomatis ke `src/data/`.
* [x] **1.2 Sistem XP & Level Up:** Monster menjatuhkan orb XP (dengan penggabungan orb berdekatan), radius magnet, rumus XP `10 + 5 * (L - 1)`, pause saat naik level, pilih 1 dari 3 upgrade + 2x acak ulang.
* [x] **1.3 Tiga monster gelombang 1:** Implementasi Tuyul, Pocong, dan Genderuwo + mini boss Raja Genderuwo.
* [x] **1.4 Peta chunk & rintangan:** Peta procedural berbasis *seed* dengan chunk di sekitar pemain, rintangan pohon/batu, dan transparansi pohon yang menutupi kendaraan.
* [x] **1.5 Alur UI & layar hasil:** Menu utama, pilih durasi (10 menit), **pemilihan tingkat kesulitan (`Mudah / Normal / Sulit`)**, HUD bermain (HP, XP, timer, peluru, tombol Auto), layar jeda, dan layar hasil.
* [x] **1.6 Rasa bermain & VFX dasar (*game feel*):** Kedipan & pantulan saat monster kena pukul, *squash & stretch* ringan, *hitstop* mikro pada momen besar, bodi kendaraan miring saat belok, getaran layar, sorot kerucut lampu depan kendaraan, partikel percikan/hit, dan audio sintesis dasar (Web Audio).
* [x] **1.7 Uji teknis mabar (Spike):** Eksperimen kecil Colyseus: 2 kendaraan bergerak bersama di 2 tab/browser berbeda untuk memvalidasi pemisahan `simulation/` sebelum masuk Tahap 2.

---

## Tahap 2: Solo Lengkap
**Syarat selesai:** Semua konten solo tersedia, grafis dipoles sambil menjaga FPS, dan pemain uji coba mau main lagi.

* [x] **2.1 Kendaraan lengkap:** Tambahkan Pikap dan Truk (ukuran kendaraan lebih besar, slot senjata atap tambahan) dengan mekanik tabrakan penuh (monster kecil terpental, monster besar menahan laju).
* [x] **2.2 Senjata, modul, & evolusi:** Implementasi seluruh senjata utama, senjata otomatis, modul pasif, visual senjata di bodi kendaraan, dan 12 kombo evolusi Pusaka.
* [x] **2.3 Monster & boss gelombang 2–3:** Tambahkan monster lanjutan, sifat monster elite, boss lanjutan hingga Buto Ijo, dan mode 15 & 20 menit.
* [x] **2.4 Titik menarik peta:** Peti suplai, pos ronda (pulihkan HP), altar (upgrade langka + gerombolan), lumpur, dan panah penunjuk di tepi layar.
* [ ] **2.5 Grafis, VFX lanjutan & pengaturan:** Terapkan seluruh aset `.glb` Blender teroptimasi (opsi upgrade hero/monster via Blender atau AI 3D seperti Tripo yang sudah di-*retopo*), ACES tone mapping + *color grading* (*mood shift*), HDR/IBL 512 px, *emissive bloom* selektif, *Fresnel rim light*, tekstur tanah *procedural noise* + normal/roughness map, *GPU particles* (kunang-kunang/bara/cipratan lumpur), *decals* jejak ban & ledakan, *vertex animation* angin daun/kain, *soft shadows* selektif, *secondary motion*, opsi preset Tinggi (tiruan SSS/GI & DoF menu), preset kualitas (Rendah/Sedang/Tinggi) dengan penurunan otomatis jika FPS < 30, deteksi *software renderer* + pemberitahuan nyalakan akselerasi GPU di Chrome, dan pengaturan ukuran joystick.

---

## Tahap 3: Mabar Online — Mode A (Konvoi)
**Syarat selesai:** 4 pemain bisa menyelesaikan mode 20 menit tanpa *desync* yang mengganggu.

* [ ] **3.1 Room & lobi:** Buat/gabung room via kode atau link (tanpa akun, cukup nama).
* [ ] **3.2 Sinkronisasi server-authoritative:** Server Colyseus menjalankan `simulation/` untuk posisi monster, damage, dan XP; klien melakukan interpolasi gerak.
* [ ] **3.3 Mekanik tim:** XP bersama, batas waktu pilih upgrade 15 detik (auto-pick jika habis), sistem *revive* 3 detik di dekat kendaraan hancur, dan penyesuaian jumlah/HP monster.
* [ ] **3.4 Reconnect 60 detik:** Jika koneksi putus, kendaraan dijalankan otomatis dan kebal selama 60 detik sambil menunggu pemain kembali.

---

## Tahap 4: Mabar Online — Mode B (Satu Kendaraan)
**Syarat selesai:** 2–4 pemain nyaman bermain bersama dalam satu kendaraan.

* [ ] **4.1 Peran pengemudi & penembak:** 1 pemain menyetir + upgrade mesin/pertahanan; 1–3 pemain memegang posisi senjata (atap, samping, belakang) + upgrade senjata masing-masing.
* [ ] **4.2 Auto-fill posisi kosong:** Posisi yang tidak diisi pemain dijalankan otomatis oleh sistem.