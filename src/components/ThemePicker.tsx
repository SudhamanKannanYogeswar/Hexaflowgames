import React, { useEffect } from 'react';
import { Check, Coins, Lock } from 'lucide-react';
import { THEME_ORDER, THEMES, type ThemeConfig } from '../game/themes';
import type { ThemeId } from '../game/types';
import {
  getSheetPalette,
  ModalShell,
  THEME_META,
  ThemeDioramaPreview,
} from './GameVisuals';
import { PaletteSparkIcon } from './GameIcons';

interface ThemePickerProps {
  open: boolean;
  activeTheme: ThemeId;
  unlockedThemes: ThemeId[];
  level: number;
  coins: number;
  themeCfg: ThemeConfig;
  onSelect: (id: ThemeId) => void;
  onClose: () => void;
}

export const ThemePicker: React.FC<ThemePickerProps> = ({
  open,
  activeTheme,
  unlockedThemes,
  level,
  coins,
  themeCfg,
  onSelect,
  onClose,
}) => {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const pal = getSheetPalette(themeCfg);

  return (
    <ModalShell
      open={open}
      title="Worlds"
      subtitle="Pick your 3D atmosphere"
      icon={<PaletteSparkIcon size={32} />}
      headerBg="linear-gradient(180deg, #b073ff 0%, #732ce8 100%)"
      headerEdge="#4612a3"
      headerText="#ffffff"
      maxWidthClass="max-w-[368px]"
      ariaLabel="Themes"
      themeCfg={themeCfg}
      onClose={onClose}
    >
      <div className="grid grid-cols-2 gap-3">
        {THEME_ORDER.map((id) => {
          const t = THEMES[id];
          const meta = THEME_META[id];
          const unlocked = unlockedThemes.includes(id);
          const active = activeTheme === id;
          const canAfford = coins >= t.unlockCoins || level >= t.unlockLevel;

          return (
            <button
              key={id}
              type="button"
              onClick={() => onSelect(id)}
              aria-label={meta.name}
              aria-pressed={active}
              className="btn-tactile flex flex-col gap-2 p-2.5 rounded-2xl text-left"
              style={
                {
                  background: active ? pal.surface : pal.surfaceAlt,
                  border: active
                    ? `2.5px solid ${themeCfg.hudAccent}`
                    : `1.5px solid ${pal.border}`,
                  '--btn-edge': active
                    ? pal.accentEdge
                    : themeCfg.isDark
                      ? 'rgba(0,0,0,0.45)'
                      : 'rgba(28,36,32,0.12)',
                  opacity: unlocked || canAfford ? 1 : 0.72,
                } as React.CSSProperties
              }
            >
              <ThemeDioramaPreview themeId={id} className="w-full h-[76px]" />
              <div className="flex items-end justify-between gap-1 px-0.5">
                <div className="flex flex-col min-w-0">
                  <span className="text-sm font-extrabold leading-tight truncate">
                    {meta.name}
                  </span>
                  <span className="text-[10px] font-bold opacity-65 truncate">
                    {meta.mood}
                  </span>
                </div>

                {active ? (
                  <span
                    className="w-6 h-6 rounded-lg flex items-center justify-center shrink-0"
                    style={{
                      background: themeCfg.hudAccent,
                      color: themeCfg.hudAccentText,
                    }}
                  >
                    <Check size={13} strokeWidth={3} />
                  </span>
                ) : unlocked ? (
                  <span
                    className="px-2 h-6 rounded-lg flex items-center text-[10px] font-extrabold shrink-0"
                    style={{ background: pal.surface }}
                  >
                    Use
                  </span>
                ) : (
                  <span
                    className="flex items-center gap-0.5 px-1.5 h-6 rounded-lg text-[10px] font-extrabold tabular-nums text-white shrink-0"
                    style={{
                      background: canAfford ? pal.goldBg : 'rgba(100,110,120,0.55)',
                    }}
                  >
                    {canAfford ? <Coins size={10} /> : <Lock size={10} />}
                    {t.unlockCoins}
                  </span>
                )}
              </div>
            </button>
          );
        })}
      </div>
    </ModalShell>
  );
};
