import { EVOLUTION_ORDER } from '../data/evolutions';
import {
  AUTO_WEAPON_ORDER,
  PASSIVE_MODULE_ORDER,
  type UpgradeCategory,
  type UpgradeId,
} from '../data/upgrades';
import { PRIMARY_WEAPON_ORDER } from '../data/weapons';

// All 52 real transparent Blender 5.3 renders saved in public/images/cards/
const BLENDER_CARD_PNGS = new Set<string>([
  ...PRIMARY_WEAPON_ORDER,
  ...AUTO_WEAPON_ORDER,
  ...PASSIVE_MODULE_ORDER,
  ...EVOLUTION_ORDER,
]);

export function hasBlenderCardPng(id: UpgradeId): boolean {
  return BLENDER_CARD_PNGS.has(id);
}

const SVG_GLYPHS: Partial<Record<UpgradeId, string>> = {
  // Primary weapons
  shotgun: '<path d="M3 14h14l4-2v3l-4 1H3z" fill="currentColor"/><path d="M6 16v3h3v-3M19 8l2-2M20 11h2M19 16l2 2" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  flamethrower: '<path d="M12 2c2 4 6 6 6 11a6 6 0 1 1-12 0c0-3 2-5 3-7 0 2 2 2 3 0-1-2 0-3 0-4z" fill="currentColor"/>',
  harpoon: '<path d="M4 20L19 5M19 5h-6M19 5v6M8 16l-3-1M11 13l-3-1" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" fill="none"/>',
  bamboo_bow: '<path d="M7 3c9 4 9 14 0 18M7 3v18M4 12h16M17 9l3 3-3 3" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" fill="none"/>',
  firecracker_cannon: '<circle cx="10" cy="14" r="6" fill="currentColor"/><path d="M15 9l4-4M19 2v3M22 5h-3M17 3l1 2" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>',
  nail_gun: '<path d="M3 11h13v4H3zM16 13h5M7 15v5h3v-5" stroke="currentColor" stroke-width="2.1" stroke-linejoin="round" fill="currentColor"/>',
  flower_sprayer: '<path d="M12 3c4 5 7 9 7 12a7 7 0 1 1-14 0c0-3 3-7 7-12z" fill="currentColor"/><path d="M9 14a3 3 0 0 0 3 3" stroke="#fff7e2" stroke-width="2" stroke-linecap="round" fill="none"/>',
  // Auto weapons
  roof_turret: '<rect x="5" y="12" width="14" height="6" rx="2" fill="currentColor"/><circle cx="12" cy="10" r="4" fill="currentColor"/><path d="M14 9h7M14 11h7" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  rear_mine: '<circle cx="12" cy="13" r="6" fill="currentColor"/><path d="M12 4v3M12 19v2M3 13h3M18 13h3M6 7l2 2M18 7l-2 2" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>',
  lamp_drone: '<circle cx="12" cy="9" r="4.5" fill="currentColor"/><path d="M4 6h4M16 6h4M8 14l-3 7h14l-3-7" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" fill="none"/>',
  flame_exhaust: '<path d="M3 12h7v5H3z" fill="currentColor"/><path d="M11 14c3-5 8-3 10-1-2 4-6 6-10 3z" fill="currentColor"/>',
  kentongan: '<rect x="8" y="4" width="8" height="16" rx="3" fill="currentColor"/><path d="M11 8v8" stroke="#fff7e2" stroke-width="2" stroke-linecap="round"/><path d="M4 9c-1 2-1 4 0 6M20 9c1 2 1 4 0 6" stroke="currentColor" stroke-width="2" stroke-linecap="round" fill="none"/>',
  net_launcher: '<path d="M4 4l16 16M20 4L4 20M4 12h16M12 4v16" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  molotov: '<path d="M10 4h4v4l3 4v7a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2v-7l3-4z" fill="currentColor"/><path d="M12 1c2 2 2 4 0 5-2-1-2-3 0-5z" fill="currentColor"/>',
  sonic_horn: '<path d="M4 10h4l6-5v14l-6-5H4z" fill="currentColor"/><path d="M17 9c2 2 2 4 0 6M20 6c3 3 3 9 0 12" stroke="currentColor" stroke-width="2" stroke-linecap="round" fill="none"/>',
  chain_whip: '<path d="M4 19c2-6 8-6 10-10s4-5 6-5" stroke="currentColor" stroke-width="2.6" stroke-dasharray="4 2" stroke-linecap="round" fill="none"/><circle cx="20" cy="4" r="2.2" fill="currentColor"/>',
  bambu_runcing: '<path d="M4 20L19 5M14 5h5v5M8 16l2 2M12 12l2 2" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/>',
  salt_ring: '<circle cx="12" cy="12" r="7.5" stroke="currentColor" stroke-width="2.5" stroke-dasharray="3 2.5" fill="none"/><circle cx="12" cy="12" r="2.5" fill="currentColor"/>',
  // Passives
  spike_bumper: '<path d="M3 16h18v3H3zM4 16l2-7 3 7 3-8 3 8 3-7 2 7" fill="currentColor"/>',
  energy_shield: '<path d="M12 2l8 4v6c0 5-3.4 9-8 10-4.6-1-8-5-8-10V6z" stroke="currentColor" stroke-width="2.4" fill="currentColor" fill-opacity="0.35"/>',
  field_repair: '<path d="M10 4h4v6h6v4h-6v6h-4v-6H4v-4h6z" fill="currentColor"/>',
  armored_glass: '<path d="M5 4h14l2 14H3z" stroke="currentColor" stroke-width="2.2" fill="currentColor" fill-opacity="0.25"/><path d="M8 7l5 9M12 7l3 5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  electric_fence: '<path d="M5 4v16M19 4v16M5 8h14M5 16h14M13 6l-3 6h4l-3 6" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" fill="none"/>',
  guardian_amulet: '<polygon points="12,2 19,10 12,22 5,10" fill="currentColor"/><circle cx="12" cy="10" r="2.5" fill="#fff7e2"/>',
  mud_tires: '<circle cx="12" cy="12" r="7.5" stroke="currentColor" stroke-width="3.5" stroke-dasharray="4 2" fill="none"/><circle cx="12" cy="12" r="2.5" fill="currentColor"/>',
  nitro: '<rect x="8" y="6" width="8" height="14" rx="3" fill="currentColor"/><path d="M10 3h4v3h-4zM12 10l-2 4h4l-2 4" stroke="#fff7e2" stroke-width="1.8" stroke-linejoin="round" fill="none"/>',
  radiator: '<rect x="4" y="5" width="16" height="14" rx="2" stroke="currentColor" stroke-width="2.2" fill="none"/><path d="M8 5v14M12 5v14M16 5v14" stroke="currentColor" stroke-width="2"/>',
  suspension: '<path d="M7 4h10M7 20h10M8 6l8 3-8 3 8 3-8 3" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" fill="none"/>',
  extended_mag: '<path d="M7 4h8l3 16H9z" fill="currentColor"/><path d="M9 8h6M10 12h6M11 16h6" stroke="#fff7e2" stroke-width="1.8"/>',
  quick_loader: '<path d="M4 12a8 8 0 1 1 2.3 5.7M4 17v-5h5" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" fill="none"/>',
  heavy_battery: '<rect x="3" y="7" width="18" height="12" rx="2" fill="currentColor"/><path d="M7 4h3v3H7zM14 4h3v3h-3zM13 9l-3 5h4l-3 5" stroke="#fff7e2" stroke-width="1.8" stroke-linejoin="round" fill="none"/>',
  scope: '<circle cx="12" cy="12" r="7" stroke="currentColor" stroke-width="2.2" fill="none"/><path d="M12 2v5M12 17v5M2 12h5M17 12h5" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><circle cx="12" cy="12" r="1.8" fill="currentColor"/>',
  lucky_charm: '<path d="M12 2l2.9 6.2L22 9.2l-5 4.8 1.2 7L12 17.7 5.8 21 7 14 2 9.2l7.1-1z" fill="currentColor"/>',
};

const EVO_FALLBACK =
  '<path d="M12 1.5l3.2 6.5 7.2 1-5.2 5 1.2 7.2L12 17.8 5.6 21.2l1.2-7.2-5.2-5 7.2-1z" fill="currentColor"/>';

export function renderCardEmblemSvg(id: UpgradeId, category: UpgradeCategory): string {
  const body =
    SVG_GLYPHS[id] ??
    (category === 'evolution'
      ? EVO_FALLBACK
      : '<circle cx="12" cy="12" r="7" fill="currentColor"/>');
  return `<svg viewBox="0 0 24 24" class="tarot-art-svg is-${category}" aria-hidden="true">${body}</svg>`;
}
