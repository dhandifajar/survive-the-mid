import type { AutoWeaponId, PassiveModuleId } from './upgrades';
import type { PrimaryWeaponId } from './weapons';

export type EvolutionId =
  | 'penggiling'
  | 'jalur_neraka'
  | 'kubah_petir'
  | 'turret_kembar'
  | 'pusaran_ranjau'
  | 'cincin_api'
  | 'gema_desa'
  | 'jala_setrum'
  | 'moncong_badak'
  | 'petasan_renteng'
  | 'tombak_rantai'
  | 'air_tujuh_sumur';

export const EVOLUTION_ORDER: readonly EvolutionId[] = [
  'penggiling',
  'jalur_neraka',
  'kubah_petir',
  'turret_kembar',
  'pusaran_ranjau',
  'cincin_api',
  'gema_desa',
  'jala_setrum',
  'moncong_badak',
  'petasan_renteng',
  'tombak_rantai',
  'air_tujuh_sumur',
];

export interface EvolutionConfig {
  id: EvolutionId;
  name: string;
  shortLabel: string;
  weaponKind: 'primary' | 'auto';
  weaponId: PrimaryWeaponId | AutoWeaponId;
  passiveId: PassiveModuleId;
  comboLabel: string;
  description: string;
}

export const EVOLUTIONS: Record<EvolutionId, EvolutionConfig> = {
  penggiling: {
    id: 'penggiling',
    name: 'Penggiling',
    shortLabel: 'Penggiling',
    weaponKind: 'auto',
    weaponId: 'side_saw',
    passiveId: 'spike_bumper',
    comboLabel: 'Gergaji Samping Lv.5 + Bumper Duri',
    description: 'PUSAKA: Gergaji 360° mengelilingi kendaraan dengan radius & tebasan brutal.',
  },
  jalur_neraka: {
    id: 'jalur_neraka',
    name: 'Jalur Neraka',
    shortLabel: 'Jalur Neraka',
    weaponKind: 'auto',
    weaponId: 'flame_exhaust',
    passiveId: 'turbo_engine',
    comboLabel: 'Knalpot Api Lv.5 + Mesin Turbo',
    description: 'PUSAKA: Jejak api lebar membara sepanjang jalan, makin luas saat boost!',
  },
  kubah_petir: {
    id: 'kubah_petir',
    name: 'Kubah Petir',
    shortLabel: 'Kubah Petir',
    weaponKind: 'auto',
    weaponId: 'tesla_coil',
    passiveId: 'energy_shield',
    comboLabel: 'Kumparan Petir Lv.5 + Perisai Energi',
    description: 'PUSAKA: Saat perisai pecah, meledakkan badai listrik ke 10 monster sekaligus.',
  },
  turret_kembar: {
    id: 'turret_kembar',
    name: 'Turret Kembar',
    shortLabel: 'Turret Kembar',
    weaponKind: 'auto',
    weaponId: 'roof_turret',
    passiveId: 'extended_mag',
    comboLabel: 'Turret Atap Lv.5 + Magasin Besar',
    description: 'PUSAKA: Dua laras otomatis tanpa jeda reload dengan laju tembak +50%.',
  },
  pusaran_ranjau: {
    id: 'pusaran_ranjau',
    name: 'Pusaran Ranjau',
    shortLabel: 'Pusaran Ranjau',
    weaponKind: 'auto',
    weaponId: 'rear_mine',
    passiveId: 'magnet',
    comboLabel: 'Ranjau Belakang Lv.5 + Magnet XP',
    description: 'PUSAKA: Ranjau menarik musuh ke pusat sebelum meledak sangat besar.',
  },
  cincin_api: {
    id: 'cincin_api',
    name: 'Cincin Api',
    shortLabel: 'Cincin Api',
    weaponKind: 'auto',
    weaponId: 'orbit_torch',
    passiveId: 'radiator',
    comboLabel: 'Obor Keliling Lv.5 + Radiator',
    description: 'PUSAKA: 7 obor membentuk lingkaran api penuh yang membakar semua pengejar.',
  },
  gema_desa: {
    id: 'gema_desa',
    name: 'Gema Desa',
    shortLabel: 'Gema Desa',
    weaponKind: 'auto',
    weaponId: 'kentongan',
    passiveId: 'heavy_battery',
    comboLabel: 'Kentongan Lv.5 + Aki Besar',
    description: 'PUSAKA: Gelombang kentongan seluas layar, hapus proyektil & batalkan slam boss!',
  },
  jala_setrum: {
    id: 'jala_setrum',
    name: 'Jala Setrum',
    shortLabel: 'Jala Setrum',
    weaponKind: 'auto',
    weaponId: 'net_launcher',
    passiveId: 'electric_fence',
    comboLabel: 'Jaring Lv.5 + Pagar Listrik',
    description: 'PUSAKA: Jaring melumpuhkan gerombolan sekaligus menyetrum terus-menerus.',
  },
  moncong_badak: {
    id: 'moncong_badak',
    name: 'Moncong Badak',
    shortLabel: 'Moncong Badak',
    weaponKind: 'primary',
    weaponId: 'shotgun',
    passiveId: 'spike_bumper',
    comboLabel: 'Shotgun Lv.5 + Bumper Duri',
    description: 'PUSAKA: Otomatis memuntahkan tembakan shotgun brutal setiap kali menabrak!',
  },
  petasan_renteng: {
    id: 'petasan_renteng',
    name: 'Petasan Renteng',
    shortLabel: 'Petasan Renteng',
    weaponKind: 'primary',
    weaponId: 'firecracker_cannon',
    passiveId: 'quick_loader',
    comboLabel: 'Meriam Petasan Lv.5 + Pengokang Cepat',
    description: 'PUSAKA: Setiap ledakan utama memicu 3 ledakan petasan susulan beruntun!',
  },
  tombak_rantai: {
    id: 'tombak_rantai',
    name: 'Tombak Rantai',
    shortLabel: 'Tombak Rantai',
    weaponKind: 'primary',
    weaponId: 'harpoon',
    passiveId: 'suspension',
    comboLabel: 'Harpun Lv.5 + Suspensi',
    description: 'PUSAKA: Tombak menembus 10 musuh sekaligus menyeret barisan ke arah lajunya.',
  },
  air_tujuh_sumur: {
    id: 'air_tujuh_sumur',
    name: 'Air Tujuh Sumur',
    shortLabel: 'Air 7 Sumur',
    weaponKind: 'primary',
    weaponId: 'flower_sprayer',
    passiveId: 'guardian_amulet',
    comboLabel: 'Semprotan Air Kembang Lv.5 + Jimat Pelindung',
    description: 'PUSAKA: Gelombang air suci memulihkan HP kendaraan tiap mengenai monster.',
  },
};
