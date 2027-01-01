# CATATAN.md — Devlog & Memori Proyek (Survive The-mid)

File ini mencatat progres, keputusan desain/teknis, dan hasil uji performa lintas sesi agar pengembangan tidak mulai dari nol.

## Status Saat Ini

* **Tahap aktif:** Tahap 1 — Versi Mini Solo
* **Tugas terakhir selesai:** Tahap 1, Tugas 1.6 (Audio sintesis Web Audio + revisi air cermin kubangan, jejak ban *ribbon* menyambung, roda tersembunyi di air, & senjata Lv MAX menghancurkan pohon)
* **Tugas berikutnya:** Tahap 1, Tugas 1.7 (Uji teknis mabar / Spike Colyseus)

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

## Katalog Aset 3D Blender 5.3

Seluruh **27 file `.glb`** (`public/models/`) + **28 file `.blend`** (`assets/blender/`, termasuk master showcase `gallery_preview.blend`) telah dibuat, diperiksa visual lewat `look`, dan diekspor tanpa kompresi Draco (`export_yup=True`, `export_vertex_color='MATERIAL'`, hadap depan `+Y` → Three.js `-Z`). **Total ukuran `.glb`: `2.877.260 B` (`2,74 MB`)** — jauh di bawah batas anggaran PRD (`15 MB`).

| Kategori | File `.glb` | Isi / Item | Ukuran |
| --- | --- | --- | ---: |
| Kendaraan | `vehicles/van.glb` | Survivor Van (`TurretPivot`, `MuzzlePoint`, 4 roda) | `293.612 B` |
| Kendaraan | `vehicles/pikap.glb` | Pikap Taktis Cepat (`TurretPivot`, `MuzzlePoint`, 4 roda) | `210.464 B` |
| Kendaraan | `vehicles/truk.glb` | Truk Berat V-Plow (`TurretPivot`, `MuzzlePoint`, 4 roda) | `247.800 B` |
| Monster | `monsters/tuyul.glb` | Tuyul (2 mesh: Body + Glow, siap `InstancedMesh`) | `56.200 B` |
| Monster | `monsters/pocong.glb` | Pocong (kain kafan smooth 20-ring + mata emissive) | `40.188 B` |
| Monster | `monsters/genderuwo.glb` | Genderuwo (besar, bahu lebar, mata menyala) | `57.748 B` |
| Monster | `monsters/suster_ngesot.glb` | Suster Ngesot (siluet merayap rendah) | `29.832 B` |
| Monster | `monsters/jerangkong.glb` | Jerangkong (kerangka tulang Nusantara) | `61.004 B` |
| Monster | `monsters/leak.glb` | Leak (kepala terbang bertaring + api) | `31.108 B` |
| Monster | `monsters/babi_ngepet.glb` | Babi Ngepet (bertaring & mata menyala) | `31.860 B` |
| Monster | `monsters/banaspati.glb` | Banaspati (bola api berwajah obsidian marah) | `26.976 B` |
| Monster | `monsters/kuntilanak.glb` | Kuntilanak (gaun putih & rambut panjang) | `29.420 B` |
| Monster | `monsters/kuyang.glb` | Kuyang (kepala melayang + organ menyala) | `41.540 B` |
| Monster | `monsters/sundel_bolong.glb` | Sundel Bolong (luka punggung terlihat dari 65°) | `37.920 B` |
| Monster | `monsters/siluman_ular.glb` | Siluman Ular (tubuh ular melingkar halus) | `46.440 B` |
| Monster | `monsters/wewe_gombel.glb` | Wewe Gombel (lentera gantung menyala) | `32.696 B` |
| Monster | `monsters/jelangkung.glb` | Jelangkung (kepala batok, pena, cincin penyembuh) | `26.364 B` |
| Boss | `bosses/raja_genderuwo.glb` | Raja Genderuwo | `68.392 B` |
| Boss | `bosses/ratu_kuntilanak.glb` | Ratu Kuntilanak | `35.048 B` |
| Boss | `bosses/banaspati_agung.glb` | Banaspati Agung (jendela api depan terbuka) | `45.912 B` |
| Boss | `bosses/ular_raksasa.glb` | Ular Raksasa (Naga zamrud-emas bermahkota, `2.388` tris) | `59.100 B` |
| Boss | `bosses/buto_ijo.glb` | Buto Ijo (boss akhir, kain *poleng* & gada berduri, `4.826` tris) | `274.500 B` |
| Pack Lingkungan | `props/forest_props.glb` | 7 item: `Tree_Beringin`, `Tree_PineDark`, `Tree_DeadGnarled`, `Rock_BoulderA`, `Rock_BoulderB`, `Grave_Fence`, `Mud_Puddle` | `217.376 B` |
| Pack POI | `props/poi_props.glb` | 3 item: `POI_SupplyCrate`, `POI_PosRonda`, `POI_Altar` | `167.452 B` |
| Pack Pickup | `props/pickups.glb` | 3 item: `Orb_XP_Small`, `Orb_XP_Large`, `Boss_Chest` | `99.068 B` |
| Pack Senjata | `weapons/primary_weapons.glb` | 8 senjata utama: `Wep_MachineGun`, `Wep_Shotgun`, `Wep_Flamethrower`, `Wep_Harpoon`, `Wep_BambooBow`, `Wep_FirecrackerCannon`, `Wep_NailGun`, `Wep_FlowerSprayer` | `219.860 B` |
| Pack Modul | `weapons/auto_weapons.glb` | 15 modul (14 senjata otomatis + `Auto_SpikeBumper`) | `389.380 B` |
| Showcase | `assets/blender/gallery_preview.blend` | Galeri master berisi seluruh 27 `.glb` (58 objek) dalam 5 baris rapi | `1.549.832 B` |

---

## Catatan Uji Performa (FPS)

| Tanggal | Tahap / Tugas | Perangkat | Jumlah Monster | FPS | Catatan |
| --- | --- | --- | --- | --- | --- |
| 1 Jan 2027 | Tahap 0.6 (Simulasi CPU headless) | Node.js v22 (PC dev) | 400 Tuyul | N/A | Rata-rata **0,180 ms/tick** (120 tick, 0 NaN) — ~1% budget 60 FPS |
| 1 Jan 2027 | Tahap 1.3 (Simulasi CPU headless) | Node.js v22 (PC dev) | 400 Wave 1 campuran + 3 senjata otomatis Lv.3 | N/A | Rata-rata **0,565 ms/tick** (120 tick, 0 NaN) |
| 1 Jan 2027 | Tahap 1.2 (Simulasi CPU headless) | Node.js v22 (PC dev) | 400 Tuyul + 3 senjata otomatis Lv.5 | N/A | Rata-rata **0,162 ms/tick** (120 tick, 27 kill → 14 orb tergabung) |
| - | Tahap 0.6 (Render PC) | - | 200 / 400 | - | Menunggu uji manual pengguna |
| - | Tahap 0.6 (Render HP) | - | 200 | - | Menunggu uji manual pengguna (target ≥30 FPS) |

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
* Membuat aset monster pertama di **Blender 5.3.1** (`assets/blender/tuyul.blend` → `public/models/tuyul.glb`, `2.220` segitiga, ~`55 KB`): **Tuyul** membungkuk berkepala botak besar dengan *vertex-color* + *baked fake AO* (`TuyulBody`, 1 primitive) dan mata menyala *emissive* (`TuyulEyes`, 1 primitive) — siap dipakai `InstancedMesh` (200–400 monster hanya 2 draw call) di Tugas 0.5 & 0.6.
* Merapikan struktur folder aset ke `vehicles/`, `monsters/`, `bosses/`, `props/`, dan `weapons/`, membuat manifest tipe-aman `src/data/assets.ts`, memindahkan path Van di `src/render/gameRenderer.ts` ke `/models/vehicles/van.glb`, serta menambahkan `*.blend1` / `*.blend2` ke `.gitignore`.
* Menyelesaikan seluruh **27 aset 3D Blender 5.3** (`vehicles/`: 3, `monsters/`: 14, `bosses/`: 5, `props/`: 3 pack berisi 13 item, `weapons/`: 2 pack berisi 23 item), seluruhnya terverifikasi visual via `look`, dengan total ukuran `.glb` **2,74 MB** (target PRD < 15 MB).
* Membuat master galeri `assets/blender/gallery_preview.blend` yang mengimpor seluruh 27 `.glb` (58 objek top-level) tersusun rapi dalam 5 baris tanpa tumpang tindih untuk inspeksi langsung di Blender 5.3.
* Verifikasi akhir lulus: `npm run build` sukses (exit 0), `public/models/` = 27 `.glb`, `dist/models/` = 27 `.glb`, `assets/blender/` = 28 `.blend`, serta audit isolasi `src/simulation/` bersih (`CLEAN`).
* Menyelesaikan Tahap 0, Tugas 0.5 & 0.6:
  * Menambahkan data stat `Tuyul` & konfigurasi spawn/stress (`src/data/monsters.ts`), serta stat tabrakan/ramming kendaraan (`src/data/vehicles.ts`).
  * Mengimplementasikan `SpatialGrid` zero-allocation berbasis `Int32Array` (`src/simulation/spatialGrid.ts`), *object pool* 400 slot (`src/simulation/enemyPool.ts`), AI pengejaran + separasi lembut, tumbukan peluru ↔ Tuyul, tabrakan (*ramming*) & damage kontak kendaraan ↔ Tuyul, mode Auto mengunci Tuyul terdekat, dan reset run (`src/simulation/world.ts`).
  * Merender Tuyul dengan `tuyul.glb` via `InstancedMesh` (`TuyulBody` + `TuyulEyes` = 2 draw call) + 1 draw call `blob shadow` untuk hingga 400 monster, lengkap dengan animasi lompat kecil, *hit-flash* putih, getaran kamera saat kena pukul, dan indikator reticle kunci target Auto (`src/render/gameRenderer.ts`).
  * Menambahkan penghitung `Monster` di `FpsCounter`, bar **HP** + **KILL** + overlay `KENDARAAN HANCUR` (`DriveHud`), panel kontrol stress test `12 / 200 / 400 / ULANG` (`StressControls`), dan deteksi *software renderer* dengan banner peringatan akselerasi GPU Chrome (`GpuWarning`).
  * Verifikasi: `npm run build` exit 0, isolasi `src/simulation/` = `CLEAN`, uji simulasi headless lulus 3/3 (400 Tuyul rata-rata `0,180 ms/tick`).
* Menyelesaikan Tahap 1, Tugas 1.1 & 1.2:
  * Menambahkan `src/data/upgrades.ts` (`getXpToNextLevel(L) = 10 + 5*(L-1)`, stat 5 level untuk Senapan Mesin, 3 senjata otomatis `side_saw`/`orbit_torch`/`tesla_coil`, dan 3 pasif `magnet`/`armor_plate`/`turbo_engine`), `xpMagnetMultiplier: 1.25` di `src/data/vehicles.ts`, dan `xpValue: 2` di `src/data/monsters.ts`.
  * Mengimplementasikan `src/simulation/xpOrbPool.ts` (pool 320 slot, penggabungan orb berdekatan `mergeRadius: 2.3`, orb besar `>= 10`, magnet efektif kendaraan), `src/simulation/autoWeapons.ts` (gergaji samping, obor keliling dengan dorongan radial keluar agar tidak menjebak musuh di dalam cincin, dan rantai petir kumparan Tesla zero-GC), serta mekanisme Level Up pause/3 pilihan/2× acak ulang di `src/simulation/world.ts`.
  * Merender Orb XP dari `pickups.glb` via `InstancedMesh` (kecil & besar), memasang visual `Auto_SideSaw`, `Auto_TeslaCoil`, dan `Auto_Torch` dari `auto_weapons.glb` langsung di kendaraan, serta garis petir `THREE.LineSegments` (1 draw call).
  * Menambahkan XP bar atas-tengah + *build strip* di `DriveHud`, modal `LevelUpModal` (`[1][2][3]` & `R` acak ulang, responsif PC/HP), dan `setPaused()` di `InputManager`.
  * Tuning: merapatkan radius `orbit_torch` (`2.75–3.45m`) & mengubah arah knockback obor menjauhi kendaraan sehingga efektif menjadi cincin pelindung.
  * Verifikasi: `npm run build` exit 0, isolasi `src/simulation/` = `CLEAN`, uji simulasi headless lulus **6/6** (400 Tuyul + 3 senjata otomatis Lv.5 rata-rata `0,162 ms/tick`).
* Mencatat & mengurasi 27 referensi teknik grafis/VFX & *game feel* dari pemilik proyek ke `PRD.md` (Bagian 19 & 20) dan `IMPLEMENTATION_PLAN.md` (Tugas `1.6` & `2.5`) sebagai acuan peningkatan visual ke depan (prioritas: *emissive bloom*, *Fresnel rim light*, *HDR/IBL + color grading*, *procedural terrain + PBR normal/roughness*, *GPU particles*, *decals*, *vertex animation*, *volumetric headlight cones*, *soft shadows* selektif, *squash & stretch*, *hitstop* mikro, dan *secondary motion*; opsi Tinggi: tiruan SSS/GI, DoF menu, dan model AI 3D Tripo yang wajib dioptimasi di Blender; dilewati: *Gerstner waves*, *caustics*, *coyote time*).
* Menyelesaikan Tahap 1, Tugas 1.3 sekaligus mencicil upgrade visual & VFX (sebagian `1.6` & `2.5`):
  * Menambahkan stat **Pocong** (lompat siklus `hopCycle: 0.95s`), **Genderuwo** (berat `mass: 4.5`, menahan laju kendaraan), **Raja Genderuwo** (mini boss `1100 HP`, hentakan tanah radius `6.5m` dengan telegraph `1.15s`, drop 5 orb besar), dan jadwal `WAVE1_CONFIG` (`src/data/monsters.ts`).
  * Mengimplementasikan perilaku monster gelombang 1, *telegraph* hentakan boss, *ring buffer* event VFX 64 slot zero-GC, *hitstop* mikro (25–50 ms pada momen besar), `screenShake`, serta `spawnMiniBossNow()` (`src/simulation/world.ts`, `types.ts`, `enemyPool.ts`).
  * Menambahkan lantai hutan PBR prosedural *seamless* (`map`, Sobel `normalMap`, `roughnessMap`) di `src/render/forestFloor.ts` dan sistem partikel instanced 300 slot + 120 kunang-kunang di `src/render/particleSystem.ts`.
  * Mengupgrade `src/render/gameRenderer.ts` dengan **HDR/IBL** (`PMREMGenerator` + `RoomEnvironment`), **Emissive Bloom** (`EffectComposer` + `UnrealBloomPass` + `OutputPass`, toggle `VFX: ON/OFF` & otomatis mati di *software renderer*), **Fresnel rim light** (`onBeforeCompile`) pada seluruh monster, sorot lampu depan volumetrik + `PointLight`, 4 model `.glb` gelombang 1 via `InstancedMesh`, **squash & stretch** lompat/impact, dan cincin telegraph boss.
  * Menambahkan **Boss HP Bar** di `DriveHud`, tombol **`BOSS`** dan **`VFX: ON/OFF`** di `StressControls`, serta menghubungkannya di `src/main.ts` & `src/style.css`.
  * Verifikasi: `npm run build` exit 0, isolasi `src/simulation/` = `CLEAN`, uji simulasi headless lulus **5/5** (400 Wave 1 campuran rata-rata `0,565 ms/tick`).
* Menyelesaikan Tahap 1, Tugas 1.4 + Redesign UI bertema **Hutan Mistis Nusantara**:
  * Menambahkan `src/data/map.ts` (konfigurasi `5×5` chunk `32m`, zona aman awal `12m`, 7 prop `forest_props.glb`, efek lumpur `mudSlowFactor: 0.58`) dan `src/simulation/chunkMap.ts` (pembangkitan deterministik berbasis *seed*, streaming chunk multi-kendaraan, dan `forEachPropInArea`).
  * Mengintegrasikan tumbukan lingkaran meluncur kendaraan ↔ rintangan padat, aliran monster mengelilingi pohon/batu, blokir peluru pada batang pohon/batu, dan deteksi `inMud` di `src/simulation/world.ts` & `types.ts` (termasuk perbaikan arah dorong normal saat jarak pusat = 0).
  * Merender seluruh prop `forest_props.glb` via `InstancedMesh` + bayangan pohon/batu + **transparansi pohon otomatis** (`opacity: 0.28`) saat kanopi menghalangi garis pandang kamera → kendaraan (`src/render/gameRenderer.ts`).
  * Menambahkan `getUpgradeStatDeltas()` di `src/data/upgrades.ts` dan meredesain **pop-up pemilihan upgrade** (`src/render/levelUpModal.ts`) dengan bingkai obsidian-emas, **ikon SVG per item**, **5-pip indikator level**, **delta stat nyata** (`Damage 14 → 19`, dll.), penghitung slot build, serta tombol **Acak Ulang (`R`)**.
  * Menyeragamkan tampilan HUD atas kiri/tengah/kanan (`FpsCounter` dengan titik status warna, `AutoToggle` sakelar taktis `BIDIK AUTO [T]`, `StressControls` panel `UJI GELOMBANG`, `DriveHud` dengan badge `LUMPUR` & `☠ KILL`, dan `style.css` responsif PC & HP landscape).
  * Verifikasi: `npm run build` exit 0, isolasi `src/simulation/` = `CLEAN`, uji simulasi headless lulus **4/4** (`5×5` = 25 chunk deterministik / 159 prop, streaming chunk, tumbukan prop & lumpur, serta delta stat 7×5).
* Mengerjakan paket revisi visual & gameplay berdasarkan masukan uji main pengguna:
  * **Lampu depan realistis:** mengganti bidang persegi panjang dengan geometri kipas meruncing (*tapered fan*) bergradasi Gaussian lembut di sisi tepi + **`THREE.SpotLight` nyata** (`angle: π/4.8, penumbra: 0.85, distance: 34`) yang menyorot tanah *normal-map* dan monster di depan Van (`src/render/gameRenderer.ts`).
  * **Gergaji samping 360° & evolusi visual tiap level senjata:** bilah cakram bergerigi berputar penuh 360° pada lengan baja samping (skala & warna membara naik tiap level Lv 1–5); **Obor Keliling** mendapat cincin api & jejak bara (`emitEmber`) yang berevolusi jadi **Api Pusaka biru-emas** di Lv 5; **Kumparan Petir** membesar & menembakkan petir **ganda bercabang** (cyan → ungu-cyan → emas-plasma di Lv 5); **Senapan Mesin** menaikkan ukuran & warna tracer peluru sesuai level.
  * **Orb XP diperkecil & lembut:** skala `0.56` (kecil) / `0.76` (besar) dengan *emissiveIntensity* diredam (`0.72` / `0.95`) agar tidak menyilaukan.
  * **Monster jarak jauh & Boss lebih tangguh:** menambahkan **Kuntilanak** (`kuntilanak.glb`, proyektil kutukan jarak jauh, tertahan batang pohon/batu); memperkuat **Raja Genderuwo** menjadi `2400 HP` dengan 2 fase (*enrage* `< 50% HP`, lebih cepat, lemparan kipas 5→8 proyektil, & 6→8 bola kejut saat *slam* + label `(MENGAMUK!)` di Boss HP bar).
  * **Pop-up Kartu Tarot Naik Level (referensi *Inscryption*/okultisme):** 3 kartu berkipas muncul dengan **animasi *deal* dari bawah layar** berurutan (`0 / 95 / 190ms`), bingkai tinta gelap + warna kategori, pita judul & kotak stat perkamen kuno bertinta sepia, ikon SVG besar, dan sigil berlian 5 level (`src/render/levelUpModal.ts`, `src/style.css`).
  * Mencatat rencana **pilihan tingkat kesulitan (`Mudah / Normal / Sulit`)** di Tugas `1.5` dan **kendaraan lebih besar + senjata atap tambahan** di Tugas `2.1` (`PRD.md`, `IMPLEMENTATION_PLAN.md`).
  * Verifikasi: `npm run build` exit 0 (`407ms`), isolasi `src/simulation/` = `CLEAN`, uji simulasi headless lulus **3/3**.
* Merombak visual **kartu tarot Naik Level** (`src/render/levelUpModal.ts`, `src/style.css`) agar terasa seperti **kertas karton cetak fisik** bergaya *woodcut*/perkamen: tekstur serat kertas (`feTurbulence` SVG overlay `multiply`) + vinyet tepi kusam, ketebalan pinggiran karton krem berlapis tanpa efek *glow* neon, warna bingkai tinta *matte* (teal pudar / ungu kusam / lumut kering / merah bata), jendela ilustrasi berarsir *crosshatch* dengan ikon tinta arang (`#18110c`), stempel level miring (`BARU` / `LV II–IV` / `MAX`), ornamen sudut cetak blok, pemisah berlian, serta sigil level tinta arang/merah bata. Verifikasi: `npm run build` exit 0 (`252ms`).
* Menyelesaikan **Tahap 1, Tugas 1.5 — Alur UI & Layar Hasil**:
  * Menambahkan `src/data/gameConfig.ts` (`GamePhase`, `DifficultyId` `mudah/normal/sulit` dengan pengali HP/damage/kecepatan/spawn/boss HP/XP, serta `DURATION_OPTIONS` 10 menit aktif + 15/20 terkunci).
  * Mengintegrasikan `phase`, `difficulty`, dan `targetDurationSec` di `src/simulation/` (`types.ts`, `enemyPool.ts`, `world.ts`): simulasi membeku di `'menu'`/`'paused'`, skala kesulitan otomatis untuk musuh/boss/proyektil/spawn/XP, `startRun()`, `setGamePhase()`, `togglePauseRun()`, pemicu `'victory'` saat waktu habis, dan `'defeat'` saat kendaraan hancur.
  * Membuat `src/render/menuOverlay.ts` (Menu Utama, Layar Jeda, dan Layar Hasil Menang/Kalah terpadu bergaya kertas cetak/tinta arang serasi kartu tarot) dan menghapus `#destroyed-overlay` lama dari `src/render/driveHud.ts`.
  * Menambahkan **timer hitung mundur** (`10:00`, peringatan kuning `<1:00`, merah `<0:30`) di `#xp-hud` dan **tombol jeda `II`** di `#drive-hud`, pintasan `Esc`/`P` (jeda) dan `Enter` (mulai/main lagi), serta visibilitas HUD berbasis `data-phase` di `src/main.ts` & `src/style.css` (termasuk aturan responsif HP *landscape*).
  * Verifikasi: `npm run build` exit 0 (`387ms`), isolasi `src/simulation/` = `SIM_ISOLATION_CLEAN`, uji simulasi headless via `rolldown` lulus seluruhnya (`mudahHp: 22 < normalHp: 28 < sulitHp: 39`, `sulitBossHp: 3480`, pause/victory/defeat/restart OK).
  * **Perbaikan audit 1.5:** mereset sentuhan/keyboard/command yang tertahan saat jeda/menu (`TouchControls.resetInput()`, `InputManager.setPaused()` & early-return `onKeyDown`), membersihkan partikel/kamera/cache visual senjata saat reset run + animasi kunang-kunang menu tetap hidup + menyembunyikan reticle di luar gameplay (`ParticleSystem.clear()`, `GameRenderer`), mengosongkan `pendingLevelUps` saat menang/kalah & membebaskan 1 slot non-boss saat `spawnMiniBossNow()` penuh 400 (`world.ts`), menyinkronkan pembulatan timer hitung mundur (`ceil` di HUD & Jeda, `targetDurationSec` penuh saat Menang), membungkus `#xp-hud` + `#boss-hp-hud` dalam `#top-center-dock` agar tidak tumpang tindih & ikut tersembunyi di layar hasil, memindahkan `#gpu-warning-banner` ke bawah agar terlihat di Menu Utama, memperbaiki *scroll* `.paper-overlay` dengan `margin: auto` + `touch-action: pan-y`, guard `document.activeElement` untuk tombol `Enter`, serta guard `phase === 'playing'` di `LevelUpModal`. Verifikasi akhir: `npm run build` exit 0 (`307ms`), `SIM_ISOLATION_CLEAN`, dan seluruh **7/7** uji audit headless lulus (termasuk `spawnMiniBossNow` saat pool penuh 400).
* Meredesain **Home Menu, Layar Jeda (`GAME PAUSED`), dan Layar Hasil** ke gaya **komik retro / novel grafis *action-movie*** sesuai referensi pengguna (`src/render/menuOverlay.ts`, `src/style.css`, `src/main.ts`, `src/input/inputManager.ts`):
  * Membuat poster aksi komik `public/images/menu_hero.jpg` (`1152×864`, **`297.823 B` / ~`291 KB`**) bergambar Survivor Van berlapis besi menabrak Tuyul & Pocong sambil menembakkan turret atap dengan Genderuwo di belakang.
  * **Home Menu:** panel kiri krem bertinta tebal dengan kotak-kotak miring (`MULAI AKSI!`, `KESULITAN!`, `DURASI!`, & strip tombol cepat) + poster aksi berbingkai komik di sisi kanan (`EDISI MALAM #01`, stiker `BRAKK!!`, pita narator kuning).
  * **Layar Jeda (`GAME PAUSED`):** panel kiri bertepi sobek komik (`LANJUTKAN!`, `GRAFIK VFX: ON/OFF` sinkron dengan `StressControls`, `ULANGI!`, `MENU UTAMA!`) + panel kanan **`KONTROL`** berdiagram SVG kustom untuk **Keyboard/Mouse** dan **Kontrol HP/Sentuh**, dengan celah tengah memperlihatkan dunia 3D yang dijeda.
  * **Layar Hasil:** kartu *splash* komik (`MENANG!`/`KALAH!`, grid stat 2×2, `SUSUNAN PUSAKA`, & tombol `MAIN LAGI!`/`MENU UTAMA!`). Kartu tarot Naik Level tetap dipertahankan.
  * Verifikasi: `npm run build` exit 0 (`366ms`), `dist/images/menu_hero.jpg` terverifikasi (`297.823 B`), `SIM_ISOLATION_CLEAN`, dan `NO_STALE_PAPER_REFS`.
* Paket penyempurnaan 5 fitur berdasarkan masukan uji main pengguna:
  * **Render Blender 5.3 untuk Kartu Naik Level + efek kertas robek/terlipat:** merender **7 PNG transparan 256×256** langsung dari `.glb` Blender via `blender-mcp` ke `public/images/cards/` (`217.744 B` / ~`213 KB` total: `machine_gun`, `side_saw`, `orbit_torch` merah-oranye, `tesla_coil` cyan, `armor_plate` paku depan, `turbo_engine` semburan api, dan `magnet` tapal kuda + orb XP). `LevelUpModal` & `style.css` diperbarui dengan `.tarot-sheet` berpotongan **robek gerigi** (`clip-path`), **sudut kanan-atas terlipat** (`.tarot-fold`), garis **lipatan kertas diagonal** (`.tarot-crease`), dan `drop-shadow` mengikuti tepi sobekan.
  * **Terrain bervariasi (bukit, sungai mengalir, jalan becek):** menambahkan modul simulasi murni `src/simulation/terrain.ts` (relief `3,65 m` antara `-1,50 m` hingga `+2,15 m`, sungai berkelok setiap `96 m` dengan air `TERRAIN_WATER_LEVEL = -0.32`, jalan tanah hutan berkelok dengan ruas becek), membersihkan prop padat dari sungai/jalan di `chunkMap.ts`, menambahkan `inRiver` & `riverSlowFactor: 0.68` di `map.ts`/`types.ts`/`world.ts`, mesh tanah `96×96` ber-*vertex color* + bidang air mengalir (`createRiverWaterAssets()`), cipratan air/lumpur (`emitWaterSplash`/`emitMudSplash`), penyesuaian ketinggian & kemiringan seluruh entitas 3D (kendaraan miring mengikuti lereng), serta badge **`SUNGAI`** biru / **`LUMPUR`** di `DriveHud`.
  * **Kontrol keyboard lebih luwes & tidak kaku:** menambahkan *exponential smoothing* input keyboard (`InputManager.update(..., dt)`), *tuning* responsif Van (`src/data/vehicles.ts`: `turnRadius: 2.55`, `minTurnRate: 4.2`, `maxTurnRate: 6.4`, `driftGrip: 3.4`), serta *progressive turn-rate* & *dynamic drift grip* di `world.ts`.
  * **Obor Keliling merah menyala:** mengganti material putih GLB `Auto_TorchGlow` dengan `torchFlameMat` merah-bara, menambahkan **lidah api 2 lapis berkedip** (merah tua + oranye) dan **`PointLight` merah hangat**, serta menjaga evolusi warna Lv 1–5 tetap bernuansa merah-oranye-emas api (tidak putih/cyan).
  * **Menu Komik lebih hidup & unik:** latar semi-transparan di atas hutan 3D hidup, **sunburst komik berputar** yang berubah warna sesuai kesulitan (`AMAN SENTOSA ★` / `SIAGA MALAM ★★` / `NERAKA HUTAN!! ★★★`), pita bahaya *hazard stripe*, animasi masuk berurutan (`comicBoxSlam`), panah memantul (`▶▶`), stiker **`DOR! DOR!`** + **`BRAKK!!`**, kilatan *muzzle flare* berdenyut, *glossy sheen sweep*, *marquee ticker* berjalan, dan **paralaks 3D** mengikuti kursor (`src/render/menuOverlay.ts`, `src/style.css`).
  * Verifikasi: `npm run build` exit 0 (`291ms`), `7/7` PNG di `dist/images/cards/` (`217.744 B`), `SIM_ISOLATION_CLEAN`, dan seluruh uji headless terrain/river/mud/steering lulus (`relief: 3.65m`, `activeProps: 157`, `drySpeed: 13.8`, `riverSpeed: 9.38`, `mudSpeed: 8.72`, `turnHeadingAfter250ms: -1.32`).
* Menyelesaikan 4 catatan uji main lanjutan:
  * **Sungai lebih jarang & air realistis:** memperjarang `riverPeriod` dari `96 m` → **`260 m`** (cakupan sungai kini **`3,65%`**), menyempitkan saluran (`riverHalfWidth: 3.5`), serta mengupgrade air (`forestFloor.ts`, `gameRenderer.ts`) menjadi mesh `64×64` ber-*vertex color* **RGBA kedalaman & buih tepi** dengan albedo aliran + *normal map* ganda bergulir.
  * **Trail jejak ban mobil:** membuat `src/render/tireTrackSystem.ts` (`InstancedMesh` 360 slot / **1 draw call**) mengikuti kontur & lereng terrain, berubah warna sesuai permukaan (**lumpur**, **bekas sungai basah** selama 4 dtk, **drift/boost** karet gelap, dan tanah kering), serta memudar halus selama 11 dtk.
  * **Buff Health langka di terrain:** menambahkan `HEALTH_PICKUP_CONFIG` (`src/data/map.ts`: peluang `0.24`/chunk, jarak aman `18 m`), generasi deterministik di `chunkMap.ts` (persisten tidak respawn saat chunk di-*reload*, respawn saat `resetChunkMap`), pickup **`+25 HP` & `+6 Max HP` permanen** (`bonusMaxHp` aman saat upgrade `armor_plate`), visual **palang hijau zamrud 3D + halo berdenyut**, partikel `emitHeal()`, dan flash **`+HP BUFF!`** di `DriveHud`.
  * **Kabut menebal seiring waktu (ekstrem di mode Sulit):** menambahkan parameter kabut per kesulitan di `src/data/gameConfig.ts` (`fogMaxDensity`: Mudah `0.021`, Normal `0.0295`, **Sulit `0.044`** mulai 60 dtk), peredupan halus cahaya bulan/hemi sehingga lampu depan & obor makin krusial, serta badge **`KABUT TEBAL`** di `DriveHud`.
  * Verifikasi: `npm run build` exit 0 (`298ms`), `SIM_ISOLATION_CLEAN`, dan seluruh uji headless lulus (`riverCoveragePct: 3.65%`, `pickupCount: 32/121` = `26.4%`, persistensi & stacking `armor_plate` OK, kabut monoton).
* Menyelesaikan 4 revisi screenshot uji main + **Tahap 1, Tugas 1.6 (Web Audio & *game feel*)**:
  * **Air sungai mirip kubangan `Mud_PuddleWet` & roda tenggelam:** mengganti material air (`forestFloor.ts`, `gameRenderer.ts`) menjadi `MeshPhysicalMaterial` gelap mengilap dengan *clearcoat* (`0.78`, `roughness: 0.11`, riak *normal map* halus `0.28`), tepian lumpur gelap (`Mud_PuddleBank`), `renderOrder: 2`, serta menyembunyikan 4 roda & bayangan mobil saat masuk air (`vehRideY = Math.max(vehGroundY, TERRAIN_WATER_LEVEL - 0.34)`).
  * **Trail jejak roda terhubung (*continuous ribbon*):** menulis ulang `src/render/tireTrackSystem.ts` menjadi *ribbon* 3D dinamis menyambung (1 draw call, pool `480` segmen tanpa GC), mengikuti lereng bukit, berbagi alpha simpul sehingga bebas celah/putus saat belok tajam, dan berwarna gelap natural sesuai permukaan (kering/lumpur/basah/drift).
  * **Senjata Lv MAX (`5`) menghancurkan pohon:** menambahkan `treeHp` (`beringin: 95`, `pine: 60`, `dead: 50`) di `src/data/map.ts`, `destroyedPropIds` di `chunkMap.ts`, `canDestroyTrees` di `bulletPool.ts`, `damageTreeProp()` di `world.ts`, penghancuran pohon oleh **Senapan Mesin, Gergaji Samping, Obor Keliling, & Kumparan Petir Lv 5** (`autoWeapons.ts`), pembaruan deskripsi Lv 5 (`upgrades.ts`), serta partikel serpihan kayu & daun (`emitTreeBreak()`).
  * **Audio sintesis dasar Web Audio (Tugas `1.6`):** membuat `src/render/soundSystem.ts` (nol file audio eksternal, *compressor* + *rate limit* anti-kliping) untuk tembakan, hit, kill, tabrakan, *slam* boss, XP (*streak pitch*), *heal*, pohon tumbang, petir, *boost*, naik level pentatonik Nusantara, menang/kalah, & klik UI, lengkap dengan tombol **`AUDIO: ON/OFF`** di menu Jeda & **`SFX ON/OFF`** di `StressControls` yang sinkron.
  * Verifikasi: `npm run build` exit 0 (`484ms`), `SIM_ISOLATION_CLEAN`, dan seluruh uji headless lulus (`ALL_TREE_AND_TASK16_TESTS_PASSED`: Lv 1 tidak merusak pohon, Lv 5 MG/Gergaji/Obor menghancurkan pohon + VFX `tree_break`, persisten saat reload chunk, respawn saat reset).
* **Tahap 1 selesai — Perbaikan visual Kumparan Petir + Tugas 1.7 (Uji teknis mabar / Spike Colyseus 0.18):**
  * **Perbaikan warna listrik putih pada mobil (`src/render/gameRenderer.ts`):** mengganti material putih bawaan GLB `AutoWepGlowMat` pada `Auto_TeslaCoilGlow` di `attachAutoWeaponModels()` dengan `teslaGlowMat` tersaturasi (ditambah `teslaLight` & warna `teslaFallbackMat` non-kliping). Evolusi warna per level kini tegas & tidak memutih di bawah `UnrealBloomPass`: **Lv 1–2 cyan elektrik** (`#06b6d4`), **Lv 3–4 ungu plasma** (`#a855f7`), **Lv 5 emas badai** (`#f59e0b`) disertai denyut ringan dan penyesuaian RGB HDR sambaran petir.
  * **Spike Colyseus 0.18 (`@colyseus/core`, `@colyseus/ws-transport`, `@colyseus/sdk`, `tsx`):**
    * Protokol bersama di `src/net/spikeProtocol.ts` (`SPIKE_ROOM_NAME = 'convoy_spike'`, port `2567`, maks 4 pemain).
    * Server otoritatif `server/index.ts` & `server/rooms/ConvoySpikeRoom.ts` (diikat ke `0.0.0.0` agar bisa diakses PC maupun HP via Wi-Fi LAN, `GET /health`) yang mengimpor langsung `src/simulation/world.ts` & `chunkMap.ts` di Node.js tanpa modifikasi arsitektur, berjalan pada *fixed timestep* **30 Hz** dan menyiarkan *snapshot* `'spike_state'` **20 Hz** (termasuk hingga 64 peluru aktif).
    * Pemisahan lingkaran antar kendaraan (`vehicle-to-vehicle circle separation`) di `src/simulation/world.ts` saat `state.vehicles.length > 1` (nol beban di mode solo).
    * Klien `src/net/coopSpikeClient.ts` dengan *input edge/rate-limit* 20 Hz, interpolasi posisi/sudut kendaraan remote, replikasi peluru, dukungan `?server=` & `?mabar=1` di `src/main.ts`, `InputManager.setLocalVehicleId()`, `GameRenderer.setFocusVehicleId()`, `SoundSystem.updateFromState(state, focusVehicleId)`, serta cincin penanda pemain hanya saat multi-kendaraan aktif (cyan untuk lokal, hijau/oranye/ungu untuk rekan).
    * UI: tombol komik teal **`UJI MABAR (2 TAB)`** + pesan status/error pada `MenuOverlay` dan banner aktif `#coop-spike-banner` (`MABAR SPIKE · N/4 PEMAIN · ROOM <id>` + `KELUAR`). Mode Solo tetap utuh tanpa perubahan.
    * Script `package.json`: `npm run server`, `npm run server:once`, `npm run typecheck:server` (`server/tsconfig.json`).
  * **Verifikasi:**
    * `npm run build` (`tsc --noEmit && vite build`): exit 0 (`354ms`, `dist/assets/index-CZC4jKNq.css` `48.08 kB`, `dist/assets/index-CDu2GcsU.js` `1.047,84 kB`).
    * `npm run typecheck:server` (`tsc -p server/tsconfig.json --noEmit`): exit 0.
    * Audit isolasi `src/simulation/*.ts`: `SIM_ISOLATION_CLEAN`.
    * Uji E2E Colyseus 2 klien nyata (`verify_colyseus_spike.ts`, port `2577`): **`COLYSEUS_SPIKE_E2E_PASSED`** — 2 klien terhubung, spawn X berbeda, bergerak ke arah berlawanan (`A:(-2.25,0.00)->(-16.78,-9.24)`, `B:(2.25,0.00)->(11.46,1.82)`), `boost=true`, `bullets=true`, `ammoA=22/30`, posisi tersinkronisasi di kedua klien, dan saat B keluar A melihat 1 kendaraan tersisa.
  * **Status:** Seluruh tugas **Tahap 1 (`1.1`–`1.7`) selesai**. Berikutnya: **Tahap 2, Tugas 2.1 (Kendaraan lengkap: Pikap & Truk + tabrakan massa penuh)**.
* **Upgrade VFX & SFX Sambaran Petir (Kumparan Petir):**
  * **Simulasi (`src/simulation/types.ts`, `autoWeapons.ts`, `world.ts`):** menambahkan `'lightning'` ke `VfxEventKind`, `hopIndex` pada `LightningBoltFx` (`0` = ujung kumparan atap → target pertama, `1..6` = rantai antar monster), durasi tampil `0.26s`, callback `onLightningStrike` dengan *micro-shake* proporsional tier (`0.04` / `0.065` / `0.10`).
  * **Renderer volumetrik (`src/render/gameRenderer.ts`):** mengganti garis tipis tunggal menjadi kombinasi:
    * **Pita 3D volumetrik silang** (*cross-ribbon* aura luar + inti panas, `6` sub-segmen, *re-jag* cepat `42×/dtk`) + **busur kembar melilit** mulai **Lv 3+**.
    * **Pilar Petir Langit** vertikal (`+15 m`) menyambar target pertama pada **Lv 5 MAX**.
    * **Cabang percikan samping** (`LineSegments`) dari titik tengah petir.
    * **Cincin kejut tanah mengembang** (`lightningRingInstances`), **bola kilat plasma** di ujung kumparan & target (`lightningOrbInstances`), dan **`PointLight` kilat dinamis** (`lightningFlashLight`).
    * Tetap zero-GC dan hemat (*draw call* tambah ~3).
  * **Partikel & Audio (`src/render/particleSystem.ts`, `soundSystem.ts`):** menambahkan `emitLightningSparks()` & `emitCoilCrackle()` di pool partikel yang sudah ada (cyan/ungu/emas sesuai tier), serta melapisi `playLightning()` dengan *crackle bandpass noise* (`2400 Hz`) + hentakan *sub-thunder* (`135→46 Hz`).
  * **Verifikasi:** `npm run build` exit 0 (`401ms`, `dist/assets/index-DUqljWo-.js` `1.055,91 kB`), `npm run typecheck:server` exit 0, `SIM_ISOLATION_CLEAN`, dan uji headless **`LIGHTNING_VFX_TEST_PASSED`** (`Lv 1: bolts=2, hops=0,1, vfx=2, shake=0.040`; `Lv 5: bolts=3, hops=0,1,2, vfx=3, shake=0.100`).
* **Animasi Poster Homepage + Tahap 2, Tugas 2.1 (Kendaraan lengkap: Pikap & Truk):**
  * **Animasi Poster Homepage (`src/render/heroPosterAnimator.ts`, `menuOverlay.ts`, `style.css`):** melapisi `public/images/menu_hero.jpg` dengan *canvas overlay* 2D ringan (otomatis *pause* saat masuk gameplay — **0% beban saat main!**) ditambah *Ken Burns* halus & *recoil* pada gambar:
    * Hujan miring hutan, kabut tipis bergerak di jalan, dan kilat jauh di puncak kanopi.
    * Tembakan beruntun dari meriam atap Van lengkap dengan *muzzle flare* bintang multi-sudut, *tracer* diagonal, pantulan kilat pada kaca depan, dan sinkronisasi `.is-firing`.
    * Sorot lampu depan berkedip lembut, mata monster berdenyut (Genderuwo, Pocong, Tuyul), serta percikan ban & bara api melayang.
  * **Kendaraan Lengkap — Van, Pikap, & Truk (`src/data/vehicles.ts`, `world.ts`, `types.ts`, `gameRenderer.ts`, `tireTrackSystem.ts`, `soundSystem.ts`):**
    * **Van:** HP `100`, `maxSpeed: 13.8`, `mass: 2.2`, *Magnet XP +25%*, `maxAutoWeapons: 4`.
    * **Pikap:** HP `80`, `maxSpeed: 16.4`, `mass: 1.65`, **boost isi ulang +30% lebih cepat** (`2.45s` vs `3.5s`), `maxAutoWeapons: 4`.
    * **Truk:** HP `150`, `maxSpeed: 11.4`, `mass: 4.5`, bodi besar (`visualScale: 1.22`, `collisionRadius: 1.75`, jejak ban lebih lebar), **damage tabrakan 2× (`36`)**, kapasitas **`5` slot senjata otomatis**, dan **turret atap otomatis kembar** yang menembak musuh terdekat tanpa menghabiskan peluru utama.
    * **Mekanik tabrakan penuh berbasis massa & kecepatan:** monster kecil terpental jauh dengan perlambatan minimal; monster besar (Genderuwo/Boss) menahan laju kendaraan berbanding terbalik dengan massa (uji tabrak Genderuwo: Pikap melambat `42,0%` dmg `18,0`, Truk hanya melambat `18,0%` dmg `53,2` + *knockback* jauh).
    * **Pemilih kendaraan di Home Menu (`KENDARAAN!`)** dengan *live preview* 3D langsung di belakang menu, label stiker poster dinamis (`VAN SURVIVOR` / `PIKAP TURBO` / `TRUK BAJA`), dan sinkronisasi pilihan kendaraan ke Spike Mabar Colyseus (`spikeProtocol.ts`, `ConvoySpikeRoom.ts`, `coopSpikeClient.ts`).
  * **Verifikasi:**
    * `npm run build` (`tsc --noEmit && vite build`): exit 0 (`403ms`, `dist/assets/index-NjIZudDI.css` `48.58 kB`, `dist/assets/index-BM1NwyrG.js` `1.070,40 kB`).
    * `npm run typecheck:server`: exit 0.
    * Audit isolasi `src/simulation/*.ts`: `SIM_ISOLATION_CLEAN`.
    * Uji kendaraan `verify_vehicles_21.ts`: **`VEHICLES_21_TESTS_PASSED`** (`Truk aux turret OK | bullets=1, mainAmmo=30/30`; `Ram vs Genderuwo OK | Pikap dmg=18.0 loss=42.0% kb=2.5 | Truk dmg=53.2 loss=18.0% kb=7.4`).
    * Uji E2E Colyseus `verify_colyseus_spike.ts`: **`COLYSEUS_SPIKE_E2E_PASSED`**.
  * **Status:** Tahap 2 dimulai — **`2.1` selesai**. Berikutnya: **Tahap 2, Tugas `2.2` (Senjata, modul, & 12 kombo evolusi Pusaka)**.
* **Mode Bertahan Tanpa Batas (`∞`), HUD Survival Bersih, & Preview Garasi 3D Berputar:**
  * **Sembunyikan badge level senjata di HUD live (`src/render/driveHud.ts`):** menghapus `#build-strip` (`MG Lv.X`, `Gergaji Lv.X`, dll.) selama bermain agar rasa *survival* lebih murni & layar bersih (kekuatan senjata terbaca dari evolusi warna/efek 3D & suara). Ringkasan penuh `SUSUNAN PUSAKA` tetap ditampilkan di **Layar Hasil**.
  * **Mode Survive Tanpa Batas (`src/data/gameConfig.ts`, `types.ts`, `enemyPool.ts`, `world.ts`, `driveHud.ts`, `menuOverlay.ts`):**
    * Pilihan durasi **`TANPA BATAS ∞`** (`minutes: 0`, `isEndless: true`) di grid 2×2 Menu Utama; tidak pernah memicu `victory` dan terus berjalan sampai kendaraan hancur.
    * Eskalasi tiap 60 detik (`endlessWave`): jumlah monster `+14/gelombang`, HP monster `+14%/gelombang` (boss `+25%`), kecepatan naik bertahap (maks `+45%`), serta **Raja Genderuwo muncul ulang tiap 120 dtk**.
    * Timer HUD berubah menjadi hitung-naik **`∞ MM:SS · GX`** berwarna emas, rekor pribadi (`bestSec`, `bestKills`, `bestWave`) disimpan di `localStorage` (`survive_the_mid_endless_best_v1`), dan Layar Hasil menampilkan **`REKOR BARU!`** / **`SURVIVAL SELESAI`**.
  * **Preview Mobil 3D Berputar Pelan (`src/render/vehiclePreview3d.ts`, `menuOverlay.ts`, `style.css`):**
    * Kartu **`GARASI 3D`** di sudut kanan-bawah poster menu (bisa diperbesar 1 klik `⛶` & digeser putar manual) dengan *turntable* logam bercincin emas/cyan dan pencahayaan 3 titik.
    * Menampilkan **`van.glb`**, **`pikap.glb`**, dan **`truk.glb`** (termasuk skala lebih besar & turret atap kembar Truk) berputar pelan 360°, dengan animasi *pop-in* saat ganti kendaraan dan **otomatis *pause* saat gameplay** (`0%` beban saat main).
  * **Verifikasi:** `npm run build` exit 0 (`558ms`, `dist/assets/index-DWH1XuK1.css` `50.82 kB`, `dist/assets/index-D3tByrEq.js` `1.079,46 kB`), `npm run typecheck:server` exit 0, `SIM_ISOLATION_CLEAN`, dan uji headless **`ENDLESS_MODE_TEST_PASSED`** (`wave=11 | target=16->156 | tuyulHp=28->67 | nextBoss=770s`).
* **Tahap 2, Tugas `2.2` — Senjata Utama, Senjata Otomatis, Modul Pasif, & 12 Kombo Evolusi Pusaka (SELESAI & DIAUDIT):**
  * **8 Senjata Utama (`src/data/weapons.ts`, `world.ts`, `bulletPool.ts`, `menuOverlay.ts`):** Senapan Mesin, Shotgun (5 sebar), Pelontar Api (tembus area), Harpun (tembus 5), Panah Bambu (3 arah), Meriam Petasan (ledakan AoE), Senapan Paku (*slow*), & Semprotan Air Kembang (*knockback* gelombang + *slow*), lengkap dengan panel pemilih **`SENJATA UTAMA!`** (grid 4×2) di Menu Utama & *preview* 3D langsung pada `VehiclePreview3D`.
  * **14 Senjata Otomatis (`src/data/upgrades.ts`, `src/simulation/autoWeapons.ts`):** Gergaji Samping, Turret Atap, Ranjau Belakang, Kumparan Petir, Drone Lampu, Knalpot Api, Obor Keliling, Kentongan (hapus proyektil & batal *slam* boss), Jaring, Molotov, Klakson Gelegar, Cambuk Rantai, Pelontar Bambu Runcing, & Taburan Garam — dengan pool *zero-GC* baru (`hazardZones`, `mines`, `shockwaves`).
  * **18 Modul Pasif (`src/data/upgrades.ts`, `world.ts`):**
    * Pertahanan: Pelat Baja, Bumper Duri, Perisai Energi (serap 1 serangan + *cooldown*), Bengkel Darurat (*regen* HP), Kaca Berlapis, Pagar Listrik, Jimat Pelindung (bangkit 1× + kebal).
    * Mesin: Mesin Turbo, Ban Lumpur, Nitro, Radiator, Suspensi.
    * Utilitas: Magnet XP, Magasin Besar, Pengokang Cepat, Aki Besar, Teropong, Gantungan Hoki.
  * **12 Kombo Evolusi Pusaka (`src/data/evolutions.ts`, `world.ts`, `autoWeapons.ts`, `levelUpModal.ts`):** Penggiling, Jalur Neraka, Kubah Petir, Turret Kembar, Pusaran Ranjau, Cincin Api, Gema Desa, Jala Setrum, Moncong Badak, Petasan Renteng, Tombak Rantai, & Air Tujuh Sumur — otomatis diprioritaskan pada kartu *level-up* begitu senjata Lv.5 + modul pasangan dimiliki.
  * **Visual Bodi, Emblems, & Audio (`gameRenderer.ts`, `cardEmblems.ts`, `particleSystem.ts`, `soundSystem.ts`, `style.css`):** memuat seluruh GLB dari `primary_weapons.glb` & `auto_weapons.glb`, memasang model senjata otomatis & Bumper Duri ke bodi kendaraan saat dimiliki, bola *wireframe* Perisai Energi, Drone Lampu mengorbit, warna & skala peluru per instansi, 3 `InstancedMesh` pool baru (`hazardInstances`, `mineInstances`, `shockwaveInstances`), ikon SVG kayu/tinta untuk seluruh item & evolusi baru di luar 7 PNG Blender, kartu **PUSAKA** emas-merah, serta audio & partikel `explosion`, `shockwave`, & `revive`.
  * **Verifikasi & Audit Menyeluruh:**
    * `npm run build` (`tsc --noEmit && vite build`): exit 0 (`401ms`, `dist/assets/index-B3ix26xR.css` `51.56 kB`, `dist/assets/index-268hEpJ_.js` `1.140,94 kB`).
    * `npm run typecheck:server`: exit 0.
    * Audit isolasi `src/simulation/*.ts`: `SIM_ISOLATION_CLEAN`.
    * Audit **`audit_task_22.ts`**: **`ALL_TASK_22_AUDIT_PASSED`** (katalog 8/14/18/12 lengkap, 8 senjata utama OK, 14 senjata otomatis OK, pasif kunci + Perisai/Kubah Petir/Bangkit OK, 12 evolusi Pusaka prioritas & aktif OK, *reset pool hygiene* OK).
    * Uji regresi: **`ENDLESS_MODE_TEST_PASSED`** & **`COLYSEUS_SPIKE_E2E_PASSED`**.
  * **Status:** **`2.2` selesai & diaudit**. Berikutnya: **Tahap 2, Tugas `2.3` (Monster & boss gelombang 2–3, elite, & mode 15/20 menit)**.
* **Perbaikan Reload Halaman (PC & HP):**
  * **Shortcut browser (`Ctrl+R`, `Cmd+R`, `F5`, `Ctrl+T`, `Ctrl+P`, dll.):** menambahkan guard `event.ctrlKey || event.metaKey || event.altKey` di `src/render/levelUpModal.ts` (sebelumnya `KeyR` memanggil `event.preventDefault()` tanpa cek *modifier* sehingga memblokir `Ctrl+R` saat modal *level-up* terbuka!), `src/input/inputManager.ts`, dan `src/main.ts`.
  * **Teardown bersih konteks WebGL ganda saat reload (`pagehide`):** menambahkan pelacakan `rafId` + `unloading` serta listener `window.addEventListener('pagehide', ...)` di `src/main.ts` yang membatalkan loop `rAF`, memutus `coopClient`, dan memanggil `dispose()` (dengan `renderer.forceContextLoss()` di `gameRenderer.ts` & `vehiclePreview3d.ts`) agar Chrome/ANGLE tidak macet saat menutup 2 konteks WebGL bersamaan.
  * **Pull-to-refresh di HP:** mengubah `html, body` `touch-action: none` → `touch-action: pan-y` di `src/style.css` (sementara `#app[data-phase='playing']` & kanvas saat bermain tetap `touch-action: none` agar joystick tidak memicu refresh).
  * **Verifikasi:** `npm run build` exit 0 (`343ms`, `dist/assets/index-B0oHowfp.css` `51.64 kB`, `dist/assets/index-CrRc3XdS.js` `1.141,32 kB`), `npm run typecheck:server` exit 0. Verifikasi browser otomatis Chrome tertunda karena *remote debugging* Chrome (`DevToolsActivePort`) belum aktif; silakan uji reload langsung di PC/HP.
* **Upgrade Grafis 12 Teknik + Seluruh 52 Ikon Kartu 3D Blender 5.3 (SELESAI):**
  * **Procedural Noise, Displacement Map, Normal Map & Roughness Map (`src/render/forestFloor.ts`, `tireTrackSystem.ts`):** tekstur lantai ditingkatkan dari `256` → **`512×512`** *domain-warped fBM* + riak pasir halus + kerikil mikro; mengekspor 4 peta prosedural (`map`, `normalMap` `normalScale 1.15`, `roughnessMap` variasi lembap/pasir/humus, dan **`displacementMap`** `displacementScale 0.16, displacementBias -0.08`). Normal map air sungai ditingkatkan ke `256×256` (`normalScale 0.36`, `clearcoat 0.86`). Offset jejak ban *ribbon* dinaikkan ke `+0.09` agar bebas *z-fighting* di atas puncak displacement.
  * **HDRI Lighting (`src/render/environmentHdri.ts`):** mengganti `RoomEnvironment` polos dengan generator **HDRI 360° Malam Hutan Nusantara** prosedural (langit nila berbintang, cakrawala hangat lentera kampung, disk bulan HDR + halo perak, pantulan kabut sian) yang dipanggang via `PMREMGenerator` tanpa unduhan file `.hdr` eksternal (`environmentIntensity: 0.68`).
  * **Soft Shadows (`src/render/gameRenderer.ts`):** mengaktifkan `THREE.PCFSoftShadowMap` (`1024×1024`, `radius: 3.5`) pada `moonLight` dengan *shadow frustum* ketat `±28 m` yang mengikuti kendaraan (*texel-snapped* `0.5 m` agar bayangan tidak bergetar). Kendaraan & pohon/prop padat melempar bayangan lembut; lantai & kanopi menerima bayangan.
  * **Subsurface Scattering / SSS + Motion Blur & ACES Color Grading (`src/render/shaderEffects.ts`):** menyatukan Fresnel rim & **SSS** *view-dependent* dalam satu `onBeforeCompile` (`applyStylizedMaterialFX`) untuk kanopi pohon & jubah hantu monster; menambahkan `ShaderPass` **radial motion blur** 7-tap (halus saat ngebut/drift/Nitro, pusat kendaraan tetap tajam) + *grading* malam & *vignette* sebelum `OutputPass` (**ACES Filmic**, `exposure: 1.14`, `UnrealBloomPass` selektif).
  * **Volumetric Fog & Moonbeams (`src/render/volumetricFog.ts`):** 2 lapisan kabut tanah fBM bergulir ruang-dunia (dengan kerucut hamburan lampu depan hangat) + 14 sinar bulan (*moonbeam shafts*) bertepi Fresnel lembut dalam `InstancedMesh` (hanya **3 draw call**).
  * **Particle System + Real-Time Sand Simulation (`src/render/particleSystem.ts`):** pool partikel aksi naik `300 → 450`; ditambah simulasi **260 butir pasir/debu** (130 butir terbawa angin mengikuti `getTerrainHeight` + 130 butir semprotan pasir/kerikil dari kedua roda belakang saat ngebut/drift/boost dengan gravitasi & pantulan tanah, **1 draw call**).
  * **Graceful Fallback `VFX ON/OFF`:** mematikan toggle VFX menonaktifkan shadow map, bloom, motion blur, volumetric fog, kunang-kunang, dan partikel pasir sekaligus agar GPU *software*/HP kentang tetap lancar.
  * **52/52 Ikon Kartu 3D Blender 5.3 (`public/images/cards/*.png`, `src/render/cardEmblems.ts`, `levelUpModal.ts`, `style.css`):** merender seluruh **8 senjata utama**, **14 senjata otomatis**, **18 modul pasif**, dan **12 evolusi Pusaka emas** di **Blender 5.3.1 Eevee** (`256×256` RGBA transparan, *compression 85*, pencahayaan 3-titik, *view transform* `Standard` dengan emisi tersaturasi agar api obor merah-oranye, listrik cyan/ungu, zamrud hijau, & halo Pusaka emas tidak memutih). Total folder kartu **`1,80 MB`** (`public/` **`4,50 MB`**, `dist/` **`5,98 MB`** — jauh di bawah batas `15 MB`). Menambahkan fallback `onerror` ke SVG di `LevelUpModal` dan *drop-shadow* aura emas khusus kartu `is-evo`.
  * **Verifikasi:** `npm run build` exit 0 (`419ms`, `dist/assets/index-CH_rZkGn.css` `51.77 kB`, `dist/assets/index-D5Nzej4b.js` `1.157,79 kB`), `npm run typecheck:server` exit 0, `DIST_CARDS=52`, `DIST_TOTAL_MB=5.98`, isolasi `src/simulation/` bersih.
* **Upgrade Efek Visual Spesifik per Senjata (`src/render/weaponVfxSystem.ts`, `gameRenderer.ts`, metadata murni `src/simulation/`):**
  * **Metadata simulasi murni (zero render deps):** menambahkan `originX`/`originZ` pada `HazardZoneState` (titik lempar Molotov & Jaring), `angle` pada `ShockwaveFx` (arah tebasan Cambuk Rantai), dan `visualKind` (`'bullet' | 'flame' | 'spear' | 'arrow' | 'cracker' | 'water'`) pada `BulletState` (`types.ts`, `bulletPool.ts`, `autoWeapons.ts`, `world.ts`).
  * **Molotov & Knalpot Api / Jalur Neraka:** botol Molotov terlempar melengkung parabola sambil berputar & menebar bara, lalu pecah menjadi **kolam api *shader* fBM organik berpinggir gosong** + **lidah api 3D berkedip multi-lapis** (`firePlumeMesh`, kapasitas 240) + partikel bara naik.
  * **Ranjau Belakang & Pusaran Ranjau:** menggunakan model 3D **`Auto_RearMineBody` Blender** (dengan fallback ranjau laut berduri prosedural), lampu **LED merah/ungu berkedip**, cincin peringatan taktis putus-putus, **pusaran gravitasi ungu-emas berputar** khusus `Pusaran Ranjau`, serta **kubah ledakan bola api 3D turbulen** (`blastDomeMesh`).
  * **Jaring & Jala Setrum:** lemparan jaring mengembang di udara lalu membentang menjadi **rajutan tali belah ketupat transparan** (bolong asli, bukan lingkaran penuh) lengkap dengan 4 pemberat besi di tepi; **`Jala Setrum`** menyalakan kilat cyan di sepanjang tali.
  * **Taburan Garam:** lingkaran **taburan garam kristal putih bertekstur kasar organik** dengan pusat transparan & garis rajah emas berputar halus.
  * **Cambuk Rantai, Kentongan, Klakson Gelegar, Perisai & Jimat:** tebasan **sabit rantai besi 166°** searah sisi serang (`whipArcMesh`), **3 gelombang akustik/energi konsentris** (`sonicWaveMesh`), serta **pilar cahaya bangkit emas-zamrud** (`revivePillarMesh`).
  * **Proyektil 3D berbeda per senjata:** `bullet` (tracer), `flame` (kepulan bola api mengembang), `spear` (Harpun/Bambu Runcing bertongkat + mata tombak), `arrow` (Panah Bambu berbulu ekor), `cracker` (Petasan merah-emas berputar + bara sumbu), dan `water` (busur sabit gelombang air kembang transparan).
  * **Drone Lampu:** mengganti lingkaran kuning datar menjadi **kerucut sorot lampu volumetrik 3D** lembut ke permukaan tanah.
  * **Verifikasi:** `npm run build` exit 0 (`718ms`, `dist/assets/index-CH_rZkGn.css` `51.77 kB`, `dist/assets/index-CCz7HF1D.js` `1.185,66 kB`), `npm run typecheck:server` exit 0, `SIM_ISOLATION_CLEAN`, uji headless **`WEAPON_VFX_META_PASSED`** (`molOrigin: [5, -3], netOrigin: [5, -3], whipAngle: '1.57', spearCount: 2`).
* **Tahap 2, Tugas `2.3` — Monster & Boss Gelombang 2–3, Monster Elite, & Mode 15/20 Menit (SELESAI & DIAUDIT):**
  * **Mode Durasi 15 & 20 Menit dibuka (`src/data/gameConfig.ts`, `menuOverlay.ts`):** `10 Menit` (`XP 1.6×`), **`15 Menit` (`XP 1.25×`)**, **`20 Menit` (`XP 1.0×`, jadwal penuh hingga Buto Ijo)**, dan `Tanpa Batas ∞` (`XP 1.35×`). Jadwal kemunculan monster otomatis terkompresi proporsional terhadap durasi yang dipilih (`getDurationXpMul`).
  * **14 Monster Reguler Lengkap (`src/data/monsters.ts`, `world.ts`):** seluruh 10 monster baru dari `.glb` aktif dengan AI unik: `Suster Ngesot` (merayap berdenyut), `Jerangkong` (bangkit 1× di `60% HP`), `Leak` (terbang menembus pohon/batu), `Babi Ngepet` (ancang-ancang lalu menyeruduk lurus `2.65×`), `Banaspati` (meledak di dekat kendaraan), `Kuyang` (mencuri orb XP lalu kabur & menjatuhkannya saat mati), `Sundel Bolong` (teleport ke belakang kendaraan), `Siluman Ular` (melaju `1.48×` di lumpur/sungai), `Wewe Gombel` (memanggil 3 Tuyul), dan `Jelangkung` (menyembuhkan sekutu di radius `6.5m`).
  * **Sistem Monster Elite (`ELITE_CONFIG`, `enemyPool.ts`, `autoWeapons.ts`, `gameRenderer.ts`):** spawn berkala mulai dtk ke-25 tiap 36 dtk dengan `2.8× HP`, skala `1.34×`, cincin aura menyala `eliteRingInstances`, dan 1 dari 4 sifat acak (**`swift`** `1.45×` cepat, **`shielded`** perisai `65% HP` menyerap semua senjata lewat `applyDamageToEnemy`, **`volatile`** meledak saat mati, **`splitter`** membelah jadi 2 saat mati). Selalu menjatuhkan orb XP besar.
  * **5 Boss Progresif hingga Boss Akhir `Buto Ijo` (`BOSS_PROGRESSION_ORDER`, `driveHud.ts`):** `Raja Genderuwo` → `Ratu Kuntilanak` (teriakan kerucut + bayangan tiruan) → `Banaspati Agung` (hujan meteor *telegraph* `isMeteor` + cincin api) → `Ular Raksasa` (melingkar mengepung + semburan racun + seruduk) → **`Buto Ijo`** (`6200 HP`, hantaman gada `8.8m` + lemparan batu raksasa). Mengalahkan boss memberi jeda tenang `8 dtk`, `+15 HP`, & **`+1` peti bonus upgrade**!
  * **Render 19 GLB & Animasi Per-Perilaku (`src/render/gameRenderer.ts`):** seluruh 14 monster + 5 boss dimuat via `InstancedMesh` lengkap dengan SSS & Fresnel rim, animasi melayang/merayap/mengendap-seruduk/meledak/melata/hentakan gada, serta pewarnaan ungu khusus bayangan tiruan & aura warna sifat Elite. `TELEGRAPH_POOL_SIZE` naik `8 → 14`.
  * **Verifikasi:** `npm run build` exit 0 (`717ms`, `dist/assets/index-CH_rZkGn.css` `51.77 kB`, `dist/assets/index-Js-lepll.js` `1.206,44 kB`), `npm run typecheck:server` exit 0, `SIM_ISOLATION_CLEAN`, dan audit headless **`ALL_TASK_23_AUDIT_PASSED`** (14 monster + 5 boss, seluruh AI khusus, 4 sifat Elite, klon Ratu Kuntilanak, meteor Banaspati Agung, peti bonus boss + jeda tenang, & `xpMul` 1.6/1.25/1.0).
  * **Status:** **`2.3` selesai & diaudit**. Berikutnya: **Tahap 2, Tugas `2.4` (Titik menarik peta: Peti Suplai, Pos Ronda, Altar, & panah penunjuk arah tepi layar)**.
* **Tahap 2, Tugas `2.4` — Titik Menarik Peta (POI) & Panah Penunjuk Arah Tepi Layar (SELESAI & DIAUDIT):**
  * **Streaming POI Deterministik (`src/data/map.ts`, `src/simulation/chunkMap.ts`):** menambahkan 3 POI dari `poi_props.glb` (1 POI per *macro-block* `2×2` chunk = `64×64 m`) plus **3 POI awal terjamin** di sekitar *spawn* (`supply_crate` utara, `pos_ronda` timur, `altar` barat) dengan *clearing* `4.2 m` bebas rintangan pohon/batu dan persistensi `claimedPoiIds`.
  * **Interaksi Gameplay (`src/simulation/types.ts`, `src/simulation/world.ts`):**
    * **`Peti Suplai` (emas):** isi penuh amunisi & reset *reload*, reset *cooldown* boost, `+15 HP`, jatuhkan 3 orb XP bonus, dan *banner* kuning.
    * **`Pos Ronda` (zamrud):** pulihkan **`+55%` HP maks** (termasuk rekan konvoi dalam radius `12 m`) + gelombang pelindung mendorong musuh dalam `9 m` (diperbaiki memindai `state.enemies` langsung agar selalu akurat di tick yang sama).
    * **`Altar Keramat` (ungu):** **`+1` peti upgrade langka** (`nextLevelUpRareBoost` `4.5×` bobot *langka*), sekaligus memanggil **10 monster + 1 Elite** di sekeliling Altar!
  * **Visual 3D & Suar Cahaya (`src/render/gameRenderer.ts`):** memuat `POI_SupplyCrate`, `POI_PosRonda`, & `POI_Altar` via `InstancedMesh` dengan *emissive* tersaturasi (tidak memutih), cincin tanah berdenyut (`poiRingInstances`), serta pilar suar vertikal tipis (`poiBeaconInstances`) agar mudah terlihat menembus kabut.
  * **Panah Penunjuk Arah Tepi Layar & Toast (`src/render/edgeIndicators.ts`, `driveHud.ts`, `style.css`, `main.ts`):** 8 slot DOM *zero-GC* memproyeksikan posisi 3D → tepi layar (`projectWorldToScreen`) dengan prioritas **Boss → Rekan Konvoi → 4 POI terdekat**, lengkap dengan panah terputar, label warna, & jarak meter. Menambahkan `#poi-toast-banner` di bawah HUD atas-tengah.
  * **Verifikasi:** `npm run build` exit 0 (`428ms`, `dist/assets/index-ra7iEtiY.css` `53.38 kB`, `dist/assets/index-BVvpbkor.js` `1.218,85 kB`), `npm run typecheck:server` exit 0, `SIM_ISOLATION_CLEAN`, dan audit headless **`ALL_TASK_24_AUDIT_PASSED`** (3 POI awal bebas prop, interaksi Peti/Pos Ronda/Altar + `knockback` + *rare boost* + persistensi *claimed* + *reset* OK).
  * **Status:** **`2.4` selesai & diaudit**. Berikutnya: **Tahap 2, Tugas `2.5` (Preset kualitas Rendah/Sedang/Tinggi + auto-turun <30 FPS, *vertex animation* angin daun, & pengaturan ukuran joystick)**.


