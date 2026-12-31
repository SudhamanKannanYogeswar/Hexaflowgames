/**
 * Google AdMob integration bridge for native Capacitor Android/iOS builds.
 * Uses window.Capacitor.Plugins.AdMob dynamically so web builds stay clean
 * and gameplay never blocks when offline or running in a browser.
 */

export const ADMOB_CONFIG = {
  appId: 'ca-app-pub-7279678697929131~6619350711',
  publisherId: 'pub-7279678697929131',
  units: {
    banner: 'ca-app-pub-7279678697929131/2739127093',
    interstitial: 'ca-app-pub-7279678697929131/8673980052',
    rewardedInterstitial: 'ca-app-pub-7279678697929131/4734735048',
    rewarded: 'ca-app-pub-7279678697929131/5442000416',
  },
} as const;

// Retention-friendly frequency caps (maximizes revenue without hurting Day-1 retention)
const INTERSTITIAL_COOLDOWN_MS = 90_000;
const INTERSTITIAL_GRACE_LEVELS = 2;
const INTERSTITIAL_EVERY_N_WINS = 3;
const DEFAULT_TOP_BANNER_PX = 60;
const DAILY_AD_BONUS_KEY = 'hexa_flow_daily_ad_bonus_v1';

interface CapacitorAdMobPlugin {
  initialize: (opts?: Record<string, unknown>) => Promise<void>;
  requestConsentInfo?: (opts?: Record<string, unknown>) => Promise<{
    isConsentFormAvailable?: boolean;
    status?: string;
  }>;
  showConsentForm?: () => Promise<unknown>;
  showBanner: (opts: Record<string, unknown>) => Promise<void>;
  hideBanner?: () => Promise<void>;
  resumeBanner?: () => Promise<void>;
  prepareInterstitial: (opts: Record<string, unknown>) => Promise<void>;
  showInterstitial: () => Promise<void>;
  prepareRewardVideoAd: (opts: Record<string, unknown>) => Promise<void>;
  showRewardVideoAd: () => Promise<{ amount?: number; type?: string } | void>;
  prepareRewardInterstitialAd?: (opts: Record<string, unknown>) => Promise<void>;
  showRewardInterstitialAd?: () => Promise<{ amount?: number; type?: string } | void>;
  addListener?: (
    eventName: string,
    listener: (info: { height?: number; width?: number }) => void
  ) => Promise<{ remove: () => void }> | { remove: () => void };
}

function getAdMobPlugin(): CapacitorAdMobPlugin | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    Capacitor?: {
      isNativePlatform?: () => boolean;
      Plugins?: { AdMob?: CapacitorAdMobPlugin };
    };
  };
  const isNative =
    typeof win.Capacitor?.isNativePlatform === 'function' &&
    win.Capacitor.isNativePlatform();
  if (!isNative) return null;
  return win.Capacitor?.Plugins?.AdMob ?? null;
}

const isTestMode = (): boolean => import.meta.env.VITE_ADMOB_TEST_MODE === 'true';

let initialized = false;
let initPromise: Promise<void> | null = null;
let interstitialReady = false;
let rewardedReady = false;
let rewardedInterstitialReady = false;
let lastFullScreenAdAt = 0;
let winsSinceLastInterstitial = 0;

function setBannerInsetPx(px: number): void {
  if (typeof document === 'undefined') return;
  const safePx = Math.max(0, Math.min(120, Math.round(px)));
  document.documentElement.style.setProperty('--ad-banner-height', `${safePx}px`);
}

export function isNativeAdAvailable(): boolean {
  return getAdMobPlugin() !== null;
}

export function isDailyAdBonusClaimedToday(): boolean {
  try {
    const today = new Date().toISOString().slice(0, 10);
    return window.localStorage.getItem(DAILY_AD_BONUS_KEY) === today;
  } catch {
    return false;
  }
}

export function markDailyAdBonusClaimedToday(): void {
  try {
    const today = new Date().toISOString().slice(0, 10);
    window.localStorage.setItem(DAILY_AD_BONUS_KEY, today);
  } catch {
    // Non-fatal
  }
}

async function preloadInterstitial(plugin: CapacitorAdMobPlugin): Promise<void> {
  try {
    await plugin.prepareInterstitial({
      adId: ADMOB_CONFIG.units.interstitial,
      isTesting: isTestMode(),
    });
    interstitialReady = true;
  } catch {
    interstitialReady = false;
  }
}

async function preloadRewarded(plugin: CapacitorAdMobPlugin): Promise<void> {
  try {
    await plugin.prepareRewardVideoAd({
      adId: ADMOB_CONFIG.units.rewarded,
      isTesting: isTestMode(),
    });
    rewardedReady = true;
  } catch {
    rewardedReady = false;
  }
}

async function preloadRewardedInterstitial(plugin: CapacitorAdMobPlugin): Promise<void> {
  if (typeof plugin.prepareRewardInterstitialAd !== 'function') return;
  try {
    await plugin.prepareRewardInterstitialAd({
      adId: ADMOB_CONFIG.units.rewardedInterstitial,
      isTesting: isTestMode(),
    });
    rewardedInterstitialReady = true;
  } catch {
    rewardedInterstitialReady = false;
  }
}

/** Initializes AdMob, requests GDPR/UMP consent when needed, shows top adaptive banner, and preloads ads. */
export async function initAds(): Promise<void> {
  if (initialized) return;
  if (initPromise) return initPromise;

  const plugin = getAdMobPlugin();
  if (!plugin) return;

  initPromise = (async () => {
    try {
      await plugin.initialize({
        initializeForTesting: isTestMode(),
      });

      // UMP consent flow (GDPR/EEA compliance for Google Play & AdMob)
      if (typeof plugin.requestConsentInfo === 'function') {
        try {
          const info = await plugin.requestConsentInfo({});
          if (
            info?.isConsentFormAvailable &&
            info?.status === 'REQUIRED' &&
            typeof plugin.showConsentForm === 'function'
          ) {
            await plugin.showConsentForm();
          }
        } catch {
          // Non-fatal: continue gracefully
        }
      }

      // Sync exact native banner height so HUD buttons never overlap the ad
      if (typeof plugin.addListener === 'function') {
        try {
          await plugin.addListener('bannerAdSizeChanged', (info) => {
            if (typeof info?.height === 'number' && info.height > 0) {
              setBannerInsetPx(info.height);
            }
          });
          await plugin.addListener('bannerAdLoaded', () => {
            setBannerInsetPx(DEFAULT_TOP_BANNER_PX);
          });
          await plugin.addListener('bannerAdFailedToLoad', () => {
            setBannerInsetPx(0);
          });
        } catch {
          // Ignore listener registration fallback
        }
      }

      // Top adaptive banner across all screens
      try {
        await plugin.showBanner({
          adId: ADMOB_CONFIG.units.banner,
          adSize: 'ADAPTIVE_BANNER',
          position: 'TOP_CENTER',
          margin: 0,
          isTesting: isTestMode(),
        });
        setBannerInsetPx(DEFAULT_TOP_BANNER_PX);
      } catch {
        setBannerInsetPx(0);
      }

      void preloadInterstitial(plugin);
      void preloadRewarded(plugin);
      void preloadRewardedInterstitial(plugin);
      initialized = true;
    } catch {
      setBannerInsetPx(0);
    } finally {
      initPromise = null;
    }
  })();

  return initPromise;
}

/** Shows interstitial only after grace levels, every 3rd win, and respecting a 90s cooldown. */
export async function maybeShowInterstitialAfterLevel(level: number): Promise<boolean> {
  const plugin = getAdMobPlugin();
  if (!plugin) return false;

  winsSinceLastInterstitial += 1;
  if (level <= INTERSTITIAL_GRACE_LEVELS) return false;
  if (winsSinceLastInterstitial < INTERSTITIAL_EVERY_N_WINS) return false;
  if (Date.now() - lastFullScreenAdAt < INTERSTITIAL_COOLDOWN_MS) return false;

  if (!interstitialReady) {
    void preloadInterstitial(plugin);
    return false;
  }

  try {
    interstitialReady = false;
    winsSinceLastInterstitial = 0;
    lastFullScreenAdAt = Date.now();
    await plugin.showInterstitial();
    void preloadInterstitial(plugin);
    return true;
  } catch {
    void preloadInterstitial(plugin);
    return false;
  }
}

/** Shows interstitial between multiplayer matches while respecting the 90s cooldown. */
export async function maybeShowInterstitialAfterMultiplayer(): Promise<boolean> {
  const plugin = getAdMobPlugin();
  if (!plugin) return false;
  if (Date.now() - lastFullScreenAdAt < INTERSTITIAL_COOLDOWN_MS) return false;
  if (!interstitialReady) {
    void preloadInterstitial(plugin);
    return false;
  }
  try {
    interstitialReady = false;
    lastFullScreenAdAt = Date.now();
    await plugin.showInterstitial();
    void preloadInterstitial(plugin);
    return true;
  } catch {
    void preloadInterstitial(plugin);
    return false;
  }
}

/** Opt-in Rewarded video ad (2× win coins / free second-chance save). */
export async function showRewardedAd(): Promise<boolean> {
  const plugin = getAdMobPlugin();
  if (!plugin) return false;
  try {
    if (!rewardedReady) {
      await preloadRewarded(plugin);
    }
    rewardedReady = false;
    const reward = await plugin.showRewardVideoAd();
    lastFullScreenAdAt = Date.now();
    void preloadRewarded(plugin);
    return Boolean(reward === undefined || reward === null || (typeof reward.amount === 'number' && reward.amount >= 0));
  } catch {
    void preloadRewarded(plugin);
    return false;
  }
}

/** Opt-in Rewarded Interstitial ad (Daily bonus coins). */
export async function showRewardedInterstitial(): Promise<boolean> {
  const plugin = getAdMobPlugin();
  if (!plugin) return false;
  if (typeof plugin.showRewardInterstitialAd !== 'function') {
    return showRewardedAd();
  }
  try {
    if (!rewardedInterstitialReady) {
      await preloadRewardedInterstitial(plugin);
    }
    rewardedInterstitialReady = false;
    const reward = await plugin.showRewardInterstitialAd();
    lastFullScreenAdAt = Date.now();
    void preloadRewardedInterstitial(plugin);
    return Boolean(reward === undefined || reward === null || (typeof reward.amount === 'number' && reward.amount >= 0));
  } catch {
    void preloadRewardedInterstitial(plugin);
    return false;
  }
}
