import type { TileSkinId } from './types';

export interface TileSkinConfig {
  id: TileSkinId;
  unlockCoins: number;
  unlockLevel: number;
  /** Surface overrides applied on top of any active theme. */
  roughnessMul: number;
  metalnessAdd: number;
  clearcoatAdd: number;
  clearcoatRoughness: number;
  forceRim: boolean;
  rimMetalness: number;
  rimRoughness: number;
  rimEmissiveBoost: number;
  emblemMetalness: number;
  /** Pure CSS swatch styling for the zero-text skin picker card. */
  previewGradient: string;
  previewRim: string;
  previewSheen: string;
}

export const SKIN_ORDER: readonly TileSkinId[] = [
  'classic',
  'porcelain',
  'obsidian',
  'prism',
] as const;

export const TILE_SKINS: Record<TileSkinId, TileSkinConfig> = {
  classic: {
    id: 'classic',
    unlockCoins: 0,
    unlockLevel: 1,
    roughnessMul: 0.9,
    metalnessAdd: 0,
    clearcoatAdd: 0.08,
    clearcoatRoughness: 0.07,
    forceRim: false,
    rimMetalness: 0.24,
    rimRoughness: 0.32,
    rimEmissiveBoost: 0,
    emblemMetalness: 0.08,
    previewGradient: 'linear-gradient(145deg, #ff9947 0%, #ff4d5a 58%, #d92638 100%)',
    previewRim: 'rgba(255,255,255,0.68)',
    previewSheen: 'rgba(255,255,255,0.34)',
  },
  porcelain: {
    id: 'porcelain',
    unlockCoins: 90,
    unlockLevel: 4,
    roughnessMul: 0.45,
    metalnessAdd: 0.04,
    clearcoatAdd: 0.2,
    clearcoatRoughness: 0.04,
    forceRim: true,
    rimMetalness: 0.2,
    rimRoughness: 0.1,
    rimEmissiveBoost: 0.14,
    emblemMetalness: 0.18,
    previewGradient: 'linear-gradient(135deg, #ffffff 0%, #e6f6ff 42%, #3ca8e8 100%)',
    previewRim: 'rgba(255,255,255,0.96)',
    previewSheen: 'rgba(255,255,255,0.72)',
  },
  obsidian: {
    id: 'obsidian',
    unlockCoins: 160,
    unlockLevel: 8,
    roughnessMul: 0.36,
    metalnessAdd: 0.62,
    clearcoatAdd: 0.5,
    clearcoatRoughness: 0.06,
    forceRim: true,
    rimMetalness: 0.96,
    rimRoughness: 0.14,
    rimEmissiveBoost: 0.18,
    emblemMetalness: 0.92,
    previewGradient: 'linear-gradient(145deg, #3c4354 0%, #141822 52%, #d9a441 100%)',
    previewRim: 'rgba(255,212,102,0.96)',
    previewSheen: 'rgba(255,240,185,0.42)',
  },
  prism: {
    id: 'prism',
    unlockCoins: 260,
    unlockLevel: 12,
    roughnessMul: 0.32,
    metalnessAdd: 0.22,
    clearcoatAdd: 0.35,
    clearcoatRoughness: 0.03,
    forceRim: true,
    rimMetalness: 0.65,
    rimRoughness: 0.06,
    rimEmissiveBoost: 0.48,
    emblemMetalness: 0.55,
    previewGradient: 'linear-gradient(135deg, #2be4ff 0%, #8f4dff 48%, #ff4da6 100%)',
    previewRim: 'rgba(255,255,255,0.98)',
    previewSheen: 'rgba(255,255,255,0.82)',
  },
};

export function isValidTileSkinId(id: unknown): id is TileSkinId {
  return typeof id === 'string' && (SKIN_ORDER as readonly string[]).includes(id);
}

export function computeSkinMilestoneUnlocks(level: number, current: TileSkinId[]): TileSkinId[] {
  const next = new Set<TileSkinId>(current);
  next.add('classic');
  for (const id of SKIN_ORDER) {
    if (level >= TILE_SKINS[id].unlockLevel) {
      next.add(id);
    }
  }
  return Array.from(next);
}
