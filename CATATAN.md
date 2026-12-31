# CATATAN.md — Devlog & Memori Proyek (Survive The-mid)

File ini mencatat progres, keputusan desain/teknis, dan hasil uji performa lintas sesi agar pengembangan tidak mulai dari nol.

## Status Saat Ini

* **Tahap aktif:** Tahap 0 — Prototipe
* **Tugas terakhir selesai:** Tahap 0, Tugas 0.4 (Bidik manual, tembak, reload, mode Auto, & object pooling peluru via InstancedMesh)
* **Tugas berikutnya:** Tahap 0, Tugas 0.5 (Satu monster Tuyul placeholder + tumbukan lingkaran & spatial grid)

---

## Keputusan yang Sudah Dikunci

* **Nama game:** Survive The-mid
* **Stack klien:** Vite + TypeScript + Three.js
* **Stack mabar (rencana):** Node.js + Colyseus
* **Tumbukan:** Lingkaran sederhana + spatial grid
* **Alur Git:** Agent tidak menjalankan commit/push langsung; hanya menyiapkan skrip siap salin untuk pemilik proyek
* **Pemisahan modul:** `src/simulation/` murni TypeScript (tanpa Three.js/DOM/`window`), `src/render/` hanya membaca `state`
* **Kamera:** Arah tetap ~65° dari atas (hasil uji Tahap 0.3)
* **Gaya visual & pipeline aset:** 3D mid-poly / semi-realistis (bukan strict low-poly), aset dibuat di **Blender 5.3** via MCP `blender-mcp` lalu diekspor ke Three.js (`.glb` teroptimasi)
* **Akselerasi GPU browser:** Sediakan deteksi *software renderer* & pemberitahuan bagi pemain untuk menyalakan *Graphics/Hardware Acceleration* di Chrome agar lancar

## Keputusan yang Masih Terbuka

* [ ] Persetujuan final tema mistis Nusantara
* [x] Perbandingan kamera tetap 65° vs kamera ikut berputar (diuji di Tahap 0) — dikunci ke **Tetap 65°**
* [ ] Model monetisasi (gratis penuh / iklan / donasi)
* [ ] Bahasa game (Indonesia saja atau ID + EN)
* [ ] Budget aset, server, dan pemakaian agent AI

---

## Catatan Uji Performa (FPS)

| Tanggal | Tahap / Tugas | Perangkat | Jumlah Monster | FPS | Catatan |
| --- | --- | --- | --- | --- | --- |
| - | - | - | - | - | Belum ada pengujian |

---

## Log Sesi

### 31 Desember 2026
* Menyusun `PRD.md` v0.1 dengan nama game **Survive The-mid**.
* Membuat `AGENTS.md`, `CATATAN.md`, dan `IMPLEMENTATION_PLAN.md` sebagai fondasi kerja bersama agent AI.
* Merapikan nama file dokumentasi menjadi `PRD.md`, `AGENTS.md`, `CATATAN.md`, dan `IMPLEMENTATION_PLAN.md`.
* Menambahkan aturan wajib di `AGENTS.md` agar agent tidak melakukan `git commit`/`git push` langsung dan selalu memberikan skrip Git siap salin.
* Menyelesaikan Tahap 0, Tugas 0.1: setup Vite + TypeScript (strict) + Three.js dengan struktur `src/simulation/`, `src/render/`, `src/input/`, dan `src/data/`, lantai berkabut, placeholder kendaraan Van dalam array `vehicles`, penghitung FPS/ms/draw call, serta akses LAN (`--host`).
* Menyelesaikan Tahap 0, Tugas 0.2: setir berbasis arah dengan radius belok, grip lateral, dan boost (durasi + cooldown) di `src/simulation/` (angka di `src/data/vehicles.ts`), input PC (`WASD`/Panah + `Spasi`) dan multi-touch HP (`TouchControls` joystick kiri + tombol `BOOST` kanan), kamera atas ~65° smooth follow dengan zoom-out saat ngebut/boost, lantai + grid snapping tanpa batas, bodi miring saat belok, api boost, serta HUD kecepatan/boost.

### 1 Januari 2027
* Menyelesaikan Tahap 0, Tugas 0.3: menambahkan toggle cepat kamera (`CameraToggle` di kiri atas & pintasan `C`) untuk membandingkan preset **Tetap 65°** vs **Ikut 45°** (`src/data/camera.ts`), proyeksi input berbasis `cameraYaw` di `src/input/inputManager.ts` (tanpa menyentuh `src/simulation/`), serta upgrade grid lantai dua skala (2m minor + 10m major seragam). Keputusan final kamera masih menunggu hasil uji main.
* Keputusan kamera dikunci ke **Tetap 65°**; tombol toggle uji sementara dan kode mode kamera `follow` dibersihkan agar kode tetap ringkas, sementara grid lantai dua skala (2m/10m) tetap dipertahankan.
* Menyelesaikan Tahap 0, Tugas 0.4: menambahkan stat senjata **Senapan Mesin** (`src/data/weapons.ts`), *object pooling* peluru 256 slot (`src/simulation/bulletPool.ts`) tanpa alokasi di game loop, bidik manual (mouse raycast PC / joystick kanan HP), tembak (+10% bonus damage manual), reload otomatis & manual (`R` / tombol `ISI`), mode Auto (`T` / tombol `AUTO` untuk PC & HP), turret atap + *muzzle flash*, render peluru 1 draw call via `InstancedMesh`, reticle tanah, *aim-shift* kamera halus, serta indikator `PELURU`/reload di `DriveHud`.
* Menghubungkan **Blender 5.3.1** ke Antigravity menggunakan `ahujasid/mcp-for-blender` (`blender-mcp` di `~/.gemini/config/mcp_config.json`) — koneksi terverifikasi lancar.
* Memperbarui `PRD.md` (v0.2), `IMPLEMENTATION_PLAN.md`, `AGENTS.md`, dan `CATATAN.md`: arah visual bergeser dari *low-poly* ketat ke aset 3D detail/mid-poly Blender + rencana pemberitahuan aktivasi akselerasi GPU Chrome bagi pemain.
* Membuat aset hero pertama di **Blender 5.3.1** (`assets/blender/van.blend` → `public/models/van.glb`, `7.844` segitiga, ~`287 KB`): **Survivor Van** berlapis armor, bullbar depan, kaca depan berpalang besi (*flush*), lampu depan/belakang & LED atap *emissive*, rak atap dengan peti taktis & jerigen, ban serep belakang, knalpot kembar, 4 roda off-road (`WheelPivot_FL/FR`, `Wheel_FL/FR/RL/RR`), serta turret senapan mesin berat (`TurretPivot`, `MuzzlePoint`).
* Mengintegrasikan `/models/van.glb` ke `src/render/gameRenderer.ts` lewat `GLTFLoader` (fallback kotak saat loading, `TurretPivot` mengikuti bidikan + *muzzle flash* di `MuzzlePoint`, 4 roda berputar sesuai laju, roda depan belok mengikuti `steerAngle`, dan api boost kembar di belakang knalpot).