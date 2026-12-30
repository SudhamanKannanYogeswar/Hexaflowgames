import type { LeaderboardEntry } from './types';

/**
 * Clean pluggable bridge for future native App Store / Play Store integrations
 * (Game Center, Google Play Games, cloud sync, rewarded video ads).
 *
 * Defaults are strictly local & non-blocking so gameplay never stalls on
 * login errors, missing SDKs, or offline connections.
 */
export interface PlatformBridge {
  submitScore: (entry: LeaderboardEntry) => Promise<void>;
  trackEvent: (name: string, payload?: Record<string, string | number>) => void;
  isRewardedAdAvailable: () => boolean;
}

let activeBridge: PlatformBridge = {
  submitScore: async () => {
    // Offline-first default; scores are persisted locally in localStorage.
  },
  trackEvent: () => {
    // Zero-telemetry default for strict App Store / Play Store privacy compliance.
  },
  isRewardedAdAvailable: () => false,
};

export function registerPlatformBridge(bridge: Partial<PlatformBridge>): void {
  activeBridge = { ...activeBridge, ...bridge };
}

export function getPlatformBridge(): PlatformBridge {
  return activeBridge;
}
