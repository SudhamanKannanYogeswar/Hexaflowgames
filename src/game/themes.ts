import type { ThemeId } from './types';

export interface TileSwatch {
  color: string;
  accent: string;
  emblem: string;
  emissive: string;
}

export interface ThemeConfig {
  id: ThemeId;
  unlockLevel: number;
  unlockCoins: number;
  isDark: boolean;
  /** 6 bright, sunny, electric candy-jewel colors matching high-craft toy stack games. */
  tiles: readonly TileSwatch[];
  /** Studio backdrop gradient palette (top → bottom + soft radial bloom) */
  background: string;
  bgTop: string;
  bgBottom: string;
  bgGlow: string;
  fogColor: string;
  fogNear: number;
  fogFar: number;
  tableColor: string;
  tableSecondary: string;
  boardBase: string;
  boardTrim: string;
  boardTray: string;
  cellEmpty: string;
  cellBorder: string;
  cellHighlight: string;
  cellHighlightGlow: string;
  iceColor: string;
  iceEmissive: string;
  conveyorFrame: string;
  conveyorBelt: string;
  conveyorSlat: string;
  conveyorRail: string;
  bayBase: string;
  /** Realistic PBR material tuning (vivid sunny colors + sharp glossy bevel highlights) */
  tileRoughness: number;
  tileMetalness: number;
  tileClearcoat: number;
  tileClearcoatRoughness: number;
  tileTransmission: number;
  tileOpacity: number;
  tileEmissiveIntensity: number;
  useWoodGrain: boolean;
  usePorcelainFinish: boolean;
  useFrostedGlass: boolean;
  useNeonRim: boolean;
  /** Bright high-contrast 3-point toy-studio lighting rig */
  keyColor: string;
  keyIntensity: number;
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  rimColor: string;
  rimIntensity: number;
  exposure: number;
  /** UI semantic tokens (no backdrop-blur over WebGL) */
  hudBg: string;
  hudBorder: string;
  hudText: string;
  hudMuted: string;
  hudAccent: string;
  hudAccentText: string;
  hudProgressTrack: string;
  hudShadow: string;
}

export const THEME_ORDER: readonly ThemeId[] = ['nordic', 'kyoto', 'glasshouse', 'cyber'];

export const THEMES: Record<ThemeId, ThemeConfig> = {
  /** Sky Studio (Default) — crisp airy white-blue daylight, bright sculpted ceramic pads, vivid candy tiles */
  nordic: {
    id: 'nordic',
    unlockLevel: 1,
    unlockCoins: 0,
    isDark: false,
    tiles: [
      { color: '#ff9500', accent: '#ffe099', emblem: '#b34b00', emissive: '#000000' }, // Sunny Mango Orange
      { color: '#0099ff', accent: '#a8e2ff', emblem: '#004c99', emissive: '#000000' }, // Electric Sky Blue
      { color: '#ff2b3a', accent: '#ffb5ba', emblem: '#9c0814', emissive: '#000000' }, // Juicy Cherry Red
      { color: '#24cf24', accent: '#b3ffad', emblem: '#0c730c', emissive: '#000000' }, // Crisp Apple Green
      { color: '#9c36ff', accent: '#dfc2ff', emblem: '#4e0d99', emissive: '#000000' }, // Candy Grape Violet
      { color: '#ffd000', accent: '#fff2a6', emblem: '#9c6e00', emissive: '#000000' }, // Sunburst Gold
    ],
    background: '#dcebff',
    bgTop: '#f5f9ff',
    bgBottom: '#b0d0ff',
    bgGlow: '#ffffff',
    fogColor: '#d6e6ff',
    fogNear: 38,
    fogFar: 82,
    tableColor: '#e8f1ff',
    tableSecondary: '#c7ddfa',
    boardBase: '#d4e2f5',
    boardTrim: '#ffffff',
    boardTray: '#b5c8e3',
    cellEmpty: '#f5f9ff',
    cellBorder: '#c2d4ed',
    cellHighlight: '#00b4ff',
    cellHighlightGlow: '#82ebff',
    iceColor: '#66dcff',
    iceEmissive: '#0284c7',
    conveyorFrame: '#c4d8f2',
    conveyorBelt: '#244173',
    conveyorSlat: '#3b619e',
    conveyorRail: '#ffffff',
    bayBase: '#eef5ff',
    tileRoughness: 0.22,
    tileMetalness: 0.02,
    tileClearcoat: 0.85,
    tileClearcoatRoughness: 0.08,
    tileTransmission: 0,
    tileOpacity: 1,
    tileEmissiveIntensity: 0,
    useWoodGrain: false,
    usePorcelainFinish: true,
    useFrostedGlass: false,
    useNeonRim: false,
    keyColor: '#fffdf7',
    keyIntensity: 2.35,
    hemiSky: '#ffffff',
    hemiGround: '#829fd4',
    hemiIntensity: 0.72,
    rimColor: '#75cbff',
    rimIntensity: 0.65,
    exposure: 1.04,
    hudBg: 'rgba(255, 255, 255, 0.97)',
    hudBorder: 'rgba(22, 108, 214, 0.24)',
    hudText: '#112a52',
    hudMuted: '#51709c',
    hudAccent: '#1382f5',
    hudAccentText: '#ffffff',
    hudProgressTrack: 'rgba(17, 42, 82, 0.14)',
    hudShadow: '0 8px 24px rgba(14, 62, 142, 0.2)',
  },

  /** Lavender Studio — bright pastel violet backdrop, clean ivory-white pads, vibrant electric candy tiles */
  kyoto: {
    id: 'kyoto',
    unlockLevel: 3,
    unlockCoins: 150,
    isDark: false,
    tiles: [
      { color: '#ff9500', accent: '#ffe099', emblem: '#b34b00', emissive: '#000000' }, // Sunny Mango Orange
      { color: '#0099ff', accent: '#a8e2ff', emblem: '#004c99', emissive: '#000000' }, // Electric Sky Blue
      { color: '#ff2b45', accent: '#ffb8c2', emblem: '#9c081a', emissive: '#000000' }, // Candy Berry Red
      { color: '#24cf3b', accent: '#b3ffbe', emblem: '#0c731a', emissive: '#000000' }, // Juicy Arcade Green
      { color: '#9c36ff', accent: '#dfc2ff', emblem: '#4e0d99', emissive: '#000000' }, // Candy Grape Violet
      { color: '#ffd000', accent: '#fff2a6', emblem: '#9c6e00', emissive: '#000000' }, // Sunburst Gold
    ],
    background: '#d8b5f5',
    bgTop: '#ffedf7',
    bgBottom: '#9d68e8',
    bgGlow: '#ffe0f2',
    fogColor: '#cfa8f2',
    fogNear: 38,
    fogFar: 82,
    tableColor: '#e4ccfa',
    tableSecondary: '#ba94eb',
    boardBase: '#e8d8fa',
    boardTrim: '#ffffff',
    boardTray: '#be9ee0',
    cellEmpty: '#fffafd',
    cellBorder: '#dac2ed',
    cellHighlight: '#ff4da6',
    cellHighlightGlow: '#ffabd6',
    iceColor: '#75dcff',
    iceEmissive: '#0284c7',
    conveyorFrame: '#cfafe8',
    conveyorBelt: '#3b1e63',
    conveyorSlat: '#5c3391',
    conveyorRail: '#ffffff',
    bayBase: '#fdf5ff',
    tileRoughness: 0.2,
    tileMetalness: 0.02,
    tileClearcoat: 0.9,
    tileClearcoatRoughness: 0.07,
    tileTransmission: 0,
    tileOpacity: 1,
    tileEmissiveIntensity: 0,
    useWoodGrain: false,
    usePorcelainFinish: true,
    useFrostedGlass: false,
    useNeonRim: false,
    keyColor: '#fff5fb',
    keyIntensity: 2.38,
    hemiSky: '#ffeef8',
    hemiGround: '#8d6eb8',
    hemiIntensity: 0.74,
    rimColor: '#ff96d1',
    rimIntensity: 0.78,
    exposure: 1.05,
    hudBg: 'rgba(255, 252, 255, 0.97)',
    hudBorder: 'rgba(138, 52, 214, 0.26)',
    hudText: '#2c1147',
    hudMuted: '#73508f',
    hudAccent: '#c424d4',
    hudAccentText: '#ffffff',
    hudProgressTrack: 'rgba(44, 17, 71, 0.14)',
    hudShadow: '0 8px 24px rgba(72, 18, 128, 0.22)',
  },

  /** Mint Cream — warm sunlit sandstone-cream studio with crisp white pads & glossy candy tiles */
  glasshouse: {
    id: 'glasshouse',
    unlockLevel: 6,
    unlockCoins: 350,
    isDark: false,
    tiles: [
      { color: '#ff9500', accent: '#ffe099', emblem: '#b34b00', emissive: '#000000' }, // Sunny Mango
      { color: '#0099f0', accent: '#a8e6ff', emblem: '#004c80', emissive: '#000000' }, // Lagoon Sky
      { color: '#ff2b3a', accent: '#ffb5ba', emblem: '#9c0814', emissive: '#000000' }, // Poppy Red
      { color: '#1fcc56', accent: '#adf5c4', emblem: '#087028', emissive: '#000000' }, // Lush Leaf
      { color: '#8d36f5', accent: '#d9bfff', emblem: '#440c8a', emissive: '#000000' }, // Iris Gem
      { color: '#ffcc00', accent: '#fff0a6', emblem: '#996b00', emissive: '#000000' }, // Citrus Gold
    ],
    background: '#f2d9ad',
    bgTop: '#fff7e6',
    bgBottom: '#d6ac74',
    bgGlow: '#fff4d4',
    fogColor: '#edd7b0',
    fogNear: 38,
    fogFar: 82,
    tableColor: '#f7e6c6',
    tableSecondary: '#deb985',
    boardBase: '#e8d4b0',
    boardTrim: '#fff8e6',
    boardTray: '#c4a478',
    cellEmpty: '#fffcf2',
    cellBorder: '#dbcaa4',
    cellHighlight: '#ff9500',
    cellHighlightGlow: '#ffd478',
    iceColor: '#75dcff',
    iceEmissive: '#0284c7',
    conveyorFrame: '#d9bc91',
    conveyorBelt: '#4a331d',
    conveyorSlat: '#6e4e2e',
    conveyorRail: '#ffe8b8',
    bayBase: '#fff8eb',
    tileRoughness: 0.18,
    tileMetalness: 0.03,
    tileClearcoat: 0.92,
    tileClearcoatRoughness: 0.06,
    tileTransmission: 0.06,
    tileOpacity: 0.98,
    tileEmissiveIntensity: 0,
    useWoodGrain: false,
    usePorcelainFinish: false,
    useFrostedGlass: true,
    useNeonRim: false,
    keyColor: '#fff5de',
    keyIntensity: 2.4,
    hemiSky: '#fff9eb',
    hemiGround: '#a88352',
    hemiIntensity: 0.72,
    rimColor: '#ffc86b',
    rimIntensity: 0.78,
    exposure: 1.05,
    hudBg: 'rgba(255, 253, 247, 0.97)',
    hudBorder: 'rgba(196, 128, 36, 0.26)',
    hudText: '#3d240d',
    hudMuted: '#7d5a3a',
    hudAccent: '#e07a14',
    hudAccentText: '#ffffff',
    hudProgressTrack: 'rgba(61, 36, 13, 0.14)',
    hudShadow: '0 8px 24px rgba(88, 52, 16, 0.2)',
  },

  /** Royal Blue — deep electric cobalt arena matching Screen 3! */
  cyber: {
    id: 'cyber',
    unlockLevel: 10,
    unlockCoins: 600,
    isDark: true,
    tiles: [
      { color: '#ff9c00', accent: '#ffe1a6', emblem: '#9e4c00', emissive: '#e65c00' }, // Solar Amber
      { color: '#05a2ff', accent: '#b8e8ff', emblem: '#00428a', emissive: '#0062e6' }, // Neon Azure
      { color: '#ff2b45', accent: '#ffb5bf', emblem: '#940618', emissive: '#e60022' }, // Pulse Crimson
      { color: '#24db21', accent: '#baffb8', emblem: '#086b07', emissive: '#0ca30a' }, // Hyper Lime
      { color: '#9c36ff', accent: '#e0c2ff', emblem: '#42098a', emissive: '#620de6' }, // Arc Violet
      { color: '#ffd000', accent: '#fff2a6', emblem: '#946e00', emissive: '#e69d00' }, // Volt Gold
    ],
    background: '#082c8a',
    bgTop: '#0d50e0',
    bgBottom: '#020b2e',
    bgGlow: '#2482ff',
    fogColor: '#051a57',
    fogNear: 36,
    fogFar: 76,
    tableColor: '#0938ad',
    tableSecondary: '#031547',
    boardBase: '#1b3575',
    boardTrim: '#42c4ff',
    boardTray: '#0e1e4d',
    cellEmpty: '#edf4ff',
    cellBorder: '#6ea8f0',
    cellHighlight: '#19e5ff',
    cellHighlightGlow: '#9cf5ff',
    iceColor: '#66e0ff',
    iceEmissive: '#00b7ff',
    conveyorFrame: '#163375',
    conveyorBelt: '#071230',
    conveyorSlat: '#1d4191',
    conveyorRail: '#42d4ff',
    bayBase: '#dce8ff',
    tileRoughness: 0.18,
    tileMetalness: 0.08,
    tileClearcoat: 0.92,
    tileClearcoatRoughness: 0.06,
    tileTransmission: 0,
    tileOpacity: 1,
    tileEmissiveIntensity: 0.14,
    useWoodGrain: false,
    usePorcelainFinish: false,
    useFrostedGlass: false,
    useNeonRim: true,
    keyColor: '#f5faff',
    keyIntensity: 2.4,
    hemiSky: '#80c4ff',
    hemiGround: '#10245e',
    hemiIntensity: 0.66,
    rimColor: '#19e5ff',
    rimIntensity: 1.48,
    exposure: 1.06,
    hudBg: 'rgba(13, 32, 82, 0.96)',
    hudBorder: 'rgba(92, 168, 255, 0.36)',
    hudText: '#f2f7ff',
    hudMuted: '#9dc0f5',
    hudAccent: '#1eb2ff',
    hudAccentText: '#ffffff',
    hudProgressTrack: 'rgba(128, 178, 255, 0.2)',
    hudShadow: '0 10px 30px rgba(0, 8, 36, 0.52)',
  },
};
