export type GamePhase = 'menu' | 'playing' | 'paused' | 'victory' | 'defeat';

export type DifficultyId = 'mudah' | 'normal' | 'sulit';

export interface DifficultyConfig {
  id: DifficultyId;
  label: string;
  tagline: string;
  enemyHpMul: number;
  enemyDamageMul: number;
  enemySpeedMul: number;
  spawnRateMul: number;
  targetCountMul: number;
  bossHpMul: number;
  xpMul: number;
  fogBaseDensity: number;
  fogMaxDensity: number;
  fogRampStartSec: number;
  fogRampEndSec: number;
}

export const DIFFICULTY_ORDER: readonly DifficultyId[] = [
  'mudah',
  'normal',
  'sulit',
];

export const DIFFICULTIES: Record<DifficultyId, DifficultyConfig> = {
  mudah: {
    id: 'mudah',
    label: 'Mudah',
    tagline: 'HP & damage musuh ringan, cocok santai.',
    enemyHpMul: 0.65,
    enemyDamageMul: 0.58,
    enemySpeedMul: 0.88,
    spawnRateMul: 0.85,
    targetCountMul: 0.82,
    bossHpMul: 0.6,
    xpMul: 1.28,
    fogBaseDensity: 0.0155,
    fogMaxDensity: 0.021,
    fogRampStartSec: 240,
    fogRampEndSec: 540,
  },
  normal: {
    id: 'normal',
    label: 'Normal',
    tagline: 'Pengalaman standar Hutan Mistis.',
    enemyHpMul: 1.0,
    enemyDamageMul: 1.0,
    enemySpeedMul: 1.0,
    spawnRateMul: 1.0,
    targetCountMul: 1.0,
    bossHpMul: 1.0,
    xpMul: 1.0,
    fogBaseDensity: 0.0165,
    fogMaxDensity: 0.0295,
    fogRampStartSec: 150,
    fogRampEndSec: 480,
  },
  sulit: {
    id: 'sulit',
    label: 'Sulit',
    tagline: 'Gerombolan rapat, boss ganas & kabut makin menebal.',
    enemyHpMul: 1.38,
    enemyDamageMul: 1.35,
    enemySpeedMul: 1.1,
    spawnRateMul: 1.28,
    targetCountMul: 1.3,
    bossHpMul: 1.45,
    xpMul: 1.1,
    fogBaseDensity: 0.0175,
    fogMaxDensity: 0.044,
    fogRampStartSec: 60,
    fogRampEndSec: 360,
  },
};

export interface DurationOption {
  minutes: number;
  label: string;
  unlocked: boolean;
  xpMul: number;
  isEndless?: boolean;
}

export const DURATION_OPTIONS: readonly DurationOption[] = [
  { minutes: 10, label: '10 Menit', unlocked: true, xpMul: 1.6 },
  { minutes: 15, label: '15 Menit', unlocked: true, xpMul: 1.25 },
  { minutes: 20, label: '20 Menit', unlocked: true, xpMul: 1.0 },
  { minutes: 0, label: 'Tanpa Batas ∞', unlocked: true, xpMul: 1.35, isEndless: true },
];

export function getDurationXpMul(
  targetDurationSec: number,
  isEndless: boolean,
): number {
  if (isEndless) return 1.35;
  const minutes = Math.round(targetDurationSec / 60);
  if (minutes <= 10) return 1.6;
  if (minutes <= 15) return 1.25;
  return 1.0;
}

export const DEFAULT_DIFFICULTY: DifficultyId = 'normal';
export const DEFAULT_DURATION_MINUTES = 10;
