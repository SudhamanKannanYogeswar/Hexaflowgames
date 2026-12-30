import type { BeltFinishId } from './types';

export interface BeltFinishConfig {
  id: BeltFinishId;
  unlockCoins: number;
  unlockLevel: number;
  /** null means follow active theme defaults. */
  frameColor: string | null;
  railColor: string | null;
  trimColor: string | null;
  frameMetalness: number;
  railMetalness: number;
  railRoughness: number;
  railEmissive: string;
  railEmissiveIntensity: number;
  /** CSS preview swatches for the zero-text Shop tab. */
  previewBg: string;
  previewRail: string;
  previewTrim: string;
}

export const BELT_FINISH_ORDER: readonly BeltFinishId[] = [
  'classic',
  'brass',
  'jade',
  'cyber',
] as const;

export const BELT_FINISHES: Record<BeltFinishId, BeltFinishConfig> = {
  classic: {
    id: 'classic',
    unlockCoins: 0,
    unlockLevel: 1,
    frameColor: null,
    railColor: null,
    trimColor: null,
    frameMetalness: 0.14,
    railMetalness: 0.55,
    railRoughness: 0.2,
    railEmissive: '#000000',
    railEmissiveIntensity: 0,
    previewBg: 'linear-gradient(135deg, #3b6fb8 0%, #1c3f7a 100%)',
    previewRail: '#d6ebff',
    previewTrim: '#80c4ff',
  },
  brass: {
    id: 'brass',
    unlockCoins: 120,
    unlockLevel: 3,
    frameColor: '#2c3d63',
    railColor: '#ffbe2e',
    trimColor: '#ffce52',
    frameMetalness: 0.22,
    railMetalness: 0.85,
    railRoughness: 0.16,
    railEmissive: '#a66200',
    railEmissiveIntensity: 0.1,
    previewBg: 'linear-gradient(135deg, #4f3d7a 0%, #2b1e4a 100%)',
    previewRail: '#ffce47',
    previewTrim: '#ffe58f',
  },
  jade: {
    id: 'jade',
    unlockCoins: 200,
    unlockLevel: 6,
    frameColor: '#1b5e54',
    railColor: '#4be8b8',
    trimColor: '#75f2cc',
    frameMetalness: 0.18,
    railMetalness: 0.48,
    railRoughness: 0.14,
    railEmissive: '#0f7a5c',
    railEmissiveIntensity: 0.14,
    previewBg: 'linear-gradient(135deg, #1b7868 0%, #0f473e 100%)',
    previewRail: '#4be8b8',
    previewTrim: '#b3ffe6',
  },
  cyber: {
    id: 'cyber',
    unlockCoins: 300,
    unlockLevel: 10,
    frameColor: '#102454',
    railColor: '#19d3ff',
    trimColor: '#5cbaff',
    frameMetalness: 0.58,
    railMetalness: 0.82,
    railRoughness: 0.15,
    railEmissive: '#00b4ff',
    railEmissiveIntensity: 0.55,
    previewBg: 'linear-gradient(135deg, #103891 0%, #061847 100%)',
    previewRail: '#2ee3ff',
    previewTrim: '#85d6ff',
  },
};

export function isValidBeltFinishId(id: unknown): id is BeltFinishId {
  return typeof id === 'string' && (BELT_FINISH_ORDER as readonly string[]).includes(id);
}

export function computeBeltFinishUnlocks(level: number, current: BeltFinishId[]): BeltFinishId[] {
  const next = new Set<BeltFinishId>(current);
  next.add('classic');
  for (const id of BELT_FINISH_ORDER) {
    if (level >= BELT_FINISHES[id].unlockLevel) {
      next.add(id);
    }
  }
  return Array.from(next);
}
