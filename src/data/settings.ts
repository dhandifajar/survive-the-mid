export type QualityPreset = 'rendah' | 'sedang' | 'tinggi';
export type JoystickScale = 0.75 | 1 | 1.25 | 1.45;

export interface GameSettings {
  quality: QualityPreset;
  autoQuality: boolean;
  joystickScale: JoystickScale;
  audioEnabled: boolean;
}

export const SETTINGS_STORAGE_KEY = 'survive_the_mid_settings_v1';

export const QUALITY_ORDER: readonly QualityPreset[] = [
  'rendah',
  'sedang',
  'tinggi',
];

export const QUALITY_META: Record<
  QualityPreset,
  { label: string; shortLabel: string; description: string }
> = {
  rendah: {
    label: 'RENDAH',
    shortLabel: 'RND',
    description: 'Mode hemat: tanpa bayangan/bloom/kabut — FPS maksimal.',
  },
  sedang: {
    label: 'SEDANG',
    shortLabel: 'SDG',
    description: 'Seimbang: bayangan, bloom, kabut & angin aktif (HP/PC standar).',
  },
  tinggi: {
    label: 'TINGGI',
    shortLabel: 'TNG',
    description: 'Penuh: SSS, GI bounce, motion blur & DoF menu sinematik.',
  },
};

export const JOYSTICK_SCALES: readonly {
  scale: JoystickScale;
  label: string;
}[] = [
  { scale: 0.75, label: 'K' },
  { scale: 1, label: 'N' },
  { scale: 1.25, label: 'B' },
  { scale: 1.45, label: 'XL' },
];

export function getDefaultQuality(isSoftwareGpu: boolean): QualityPreset {
  if (isSoftwareGpu) {
    return 'rendah';
  }
  if (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(pointer: coarse)').matches
  ) {
    return 'sedang';
  }
  return 'tinggi';
}

function isValidQuality(value: unknown): value is QualityPreset {
  return value === 'rendah' || value === 'sedang' || value === 'tinggi';
}

function isValidJoystickScale(value: unknown): value is JoystickScale {
  return value === 0.75 || value === 1 || value === 1.25 || value === 1.45;
}

export function loadSettings(isSoftwareGpu: boolean): GameSettings {
  const defaults: GameSettings = {
    quality: getDefaultQuality(isSoftwareGpu),
    autoQuality: true,
    joystickScale: 1,
    audioEnabled: true,
  };
  if (typeof window === 'undefined') {
    return defaults;
  }
  try {
    const raw = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) {
      return defaults;
    }
    const parsed = JSON.parse(raw) as Partial<GameSettings>;
    return {
      quality: isValidQuality(parsed.quality)
        ? parsed.quality
        : defaults.quality,
      autoQuality:
        typeof parsed.autoQuality === 'boolean'
          ? parsed.autoQuality
          : defaults.autoQuality,
      joystickScale: isValidJoystickScale(parsed.joystickScale)
        ? parsed.joystickScale
        : defaults.joystickScale,
      audioEnabled:
        typeof parsed.audioEnabled === 'boolean'
          ? parsed.audioEnabled
          : defaults.audioEnabled,
    };
  } catch {
    return defaults;
  }
}

export function saveSettings(settings: GameSettings): void {
  if (typeof window === 'undefined') {
    return;
  }
  try {
    window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // ignore storage quota / privacy mode errors
  }
}
