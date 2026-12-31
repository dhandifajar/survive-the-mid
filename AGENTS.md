# AGENTS.md — Aturan Kerja Agent AI (Survive The-mid)

Dokumen ini adalah panduan permanen untuk setiap sesi pengembangan **Survive The-mid**. Baca file ini bersama `PRD.md` dan `CATATAN.md` sebelum menulis kode apa pun.

## 1. Alur Kerja Wajib per Sesi

1. **Baca konteks terlebih dahulu:** Cek `PRD.md`, `CATATAN.md`, dan `IMPLEMENTATION_PLAN.md`.
2. **Satu tugas kecil per sesi:** Kerjakan hanya tugas yang diminta. Jangan menambah fitur di luar cakupan tugas tersebut.
3. **Jelaskan rencana singkat sebelum coding:** Sebutkan file yang akan dibuat/diubah dan pendekatan teknisnya.
4. **Sertakan cara mengecek hasil:** Di akhir sesi, jelaskan langkah konkret untuk menguji di PC dan/atau HP.
5. **Perbarui catatan:** Setiap kali tugas selesai, catat progres, keputusan teknis, dan kendala di `CATATAN.md`.
6. **Jangan commit/push langsung ke repo — siapkan skrip Git saja:** Agent dilarang menjalankan `git commit` atau `git push` secara otomatis. Di akhir sesi setelah verifikasi selesai, selalu berikan skrip perintah Git siap salin agar pemilik proyek melakukan commit dan push sendiri.

## 2. Aturan Arsitektur (Jangan Dilanggar Sejak Hari Pertama)

Aturan ini wajib dipatuhi agar fitur mabar (Tahap 3) tidak memerlukan tulis ulang (*rewrite*):

* **Pemisahan ketat `simulation/` dan `render/`:**
  * `src/simulation/`: Semua logika game (gerak kendaraan, tumbukan, AI monster, HP, XP, senjata, timer). **Dilarang mengimpor Three.js, DOM, atau `window` di folder ini** agar nanti bisa dijalankan di server Node.js/Colyseus.
  * `src/render/`: Visual Three.js, kamera, efek partikel, pencahayaan, dan audio. Hanya membaca *state* dari `simulation`.
  * `src/input/`: Mengubah input PC (keyboard/mouse) dan HP (joystick/tombol) menjadi objek perintah (*command*).
  * `src/data/`: File data statis (angka kendaraan, senjata, monster, gelombang, evolusi). Jangan *hardcode* angka *balancing* di dalam logika.
* **Input berbasis perintah:** Input tidak langsung mengubah posisi kendaraan, melainkan mengirim *command* (arah setir, arah bidik, tembak, boost, auto) ke `simulation`.
* **Multi-kendaraan sejak awal:** Struktur *state* harus menyimpan kendaraan dalam koleksi/daftar (`vehicles`), bukan satu variabel tunggal (`player`).
* **Tanpa mesin fisika penuh:** Gunakan tumbukan lingkaran sederhana (*circle collision*) + *spatial grid*.

## 3. Aturan Performa & Optimasi

Target: **60 FPS di PC**, **minimal 30 FPS di HP menengah**, **200 monster bersamaan di HP** (400 di PC), **draw call < 100**, dan **unduhan awal < 15 MB**.

* Gunakan **Object Pooling** untuk peluru, monster, orb XP, dan partikel (hindari `new` dan alokasi objek berulang di dalam *game loop*).
* Gunakan **InstancedMesh** atau **BatchedMesh** untuk entitas berjumlah banyak (monster, orb XP, pohon).
* Gunakan bayangan bulat palsu (*blob shadow*) untuk monster.
* Pastikan server dev Vite bisa diakses dari jaringan lokal (`--host`) agar mudah diuji di HP lewat Wi-Fi yang sama.

## 4. Konvensi Kode

* Bahasa: **TypeScript** (strict mode).
* Build tool: **Vite**.
* Grafis: **Three.js**.
* Aset 3D: **Blender 5.3** (terhubung via MCP `blender-mcp`), ekspor `.glb` teroptimasi (quantized/ringan untuk web).
* Tulis kode yang modular, bersih, dan mudah dibaca. Hindari abstraksi berlebihan yang belum dibutuhkan pada tahap saat ini.