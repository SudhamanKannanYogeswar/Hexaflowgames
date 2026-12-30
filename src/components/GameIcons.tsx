import React from 'react';

interface IconProps {
  size?: number;
  className?: string;
}

/** Multi-faceted 3D glossy rainbow hexagon emblem for HUD progress & Home logo */
export const RainbowHexIcon: React.FC<IconProps> = ({ size = 34, className }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 64 64"
    fill="none"
    className={className}
    aria-hidden="true"
  >
    <defs>
      <filter id="rh-shadow" x="-20%" y="-20%" width="140%" height="150%">
        <feDropShadow dx="0" dy="3" stdDeviation="2.2" floodColor="#102559" floodOpacity="0.32" />
      </filter>
      <linearGradient id="rh-glint" x1="16" y1="8" x2="48" y2="56" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#ffffff" stopOpacity="0.65" />
        <stop offset="42%" stopColor="#ffffff" stopOpacity="0" />
        <stop offset="100%" stopColor="#000000" stopOpacity="0.18" />
      </linearGradient>
    </defs>
    <g filter="url(#rh-shadow)">
      {/* 6 crisp color wedges meeting at center */}
      <polygon points="32,32 32,4 56.2,18" fill="#ff9e14" />
      <polygon points="32,32 56.2,18 56.2,46" fill="#ff3b52" />
      <polygon points="32,32 56.2,46 32,60" fill="#a23bff" />
      <polygon points="32,32 32,60 7.8,46" fill="#1b8cff" />
      <polygon points="32,32 7.8,46 7.8,18" fill="#1fd64c" />
      <polygon points="32,32 7.8,18 32,4" fill="#ffd924" />
      {/* Glossy outer bevel ring */}
      <polygon
        points="32,5 55.4,18.5 55.4,45.5 32,59 8.6,45.5 8.6,18.5"
        fill="url(#rh-glint)"
        stroke="#ffffff"
        strokeWidth="2.5"
        strokeLinejoin="round"
        strokeOpacity="0.88"
      />
      {/* Sculpted glossy inner hexagon core */}
      <polygon
        points="32,19 43.2,25.5 43.2,38.5 32,45 20.8,38.5 20.8,25.5"
        fill="rgba(255,255,255,0.28)"
        stroke="rgba(255,255,255,0.72)"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <ellipse cx="26" cy="18" rx="7" ry="3.2" transform="rotate(-24 26 18)" fill="#ffffff" fillOpacity="0.52" />
    </g>
  </svg>
);

/** Chunky beveled 3D gold coin icon */
export const GoldCoinIcon: React.FC<IconProps> = ({ size = 24, className }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 48 48"
    fill="none"
    className={className}
    aria-hidden="true"
  >
    <defs>
      <linearGradient id="gc-rim" x1="10" y1="6" x2="38" y2="42" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#fff07a" />
        <stop offset="50%" stopColor="#ffb314" />
        <stop offset="100%" stopColor="#d96b00" />
      </linearGradient>
      <linearGradient id="gc-face" x1="14" y1="10" x2="34" y2="38" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#ffe55c" />
        <stop offset="100%" stopColor="#f5980a" />
      </linearGradient>
    </defs>
    <circle cx="24" cy="26" r="19" fill="#b35900" />
    <circle cx="24" cy="23" r="19" fill="url(#gc-rim)" stroke="#fff6b8" strokeWidth="1.5" />
    <circle cx="24" cy="23" r="13.5" fill="url(#gc-face)" stroke="#cc6f00" strokeWidth="1.5" />
    <path
      d="M24 14l2.7 5.5 6.1.9-4.4 4.3 1 6.1L24 27.9l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9L24 14z"
      fill="#fff6c7"
      stroke="#c76a00"
      strokeWidth="1"
      strokeLinejoin="round"
    />
    <ellipse cx="18" cy="13.5" rx="5.5" ry="2.4" transform="rotate(-26 18 13.5)" fill="#ffffff" fillOpacity="0.65" />
  </svg>
);

/** Glossy 3D bevel gear icon for top-left Settings button */
export const GearButtonIcon: React.FC<IconProps> = ({ size = 28, className }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 48 48"
    fill="none"
    className={className}
    aria-hidden="true"
  >
    <defs>
      <linearGradient id="gb-grad" x1="12" y1="6" x2="36" y2="42" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#ffffff" />
        <stop offset="100%" stopColor="#cce8ff" />
      </linearGradient>
    </defs>
    <path
      d="M21 5h6l1.3 5.2a13.6 13.6 0 014.4 1.8l4.6-2.7 4.2 4.2-2.7 4.6a13.6 13.6 0 011.8 4.4L46 23.8v6l-5.2 1.3a13.6 13.6 0 01-1.8 4.4l2.7 4.6-4.2 4.2-4.6-2.7a13.6 13.6 0 01-4.4 1.8L27 48.6h-6l-1.3-5.2a13.6 13.6 0 01-4.4-1.8l-4.6 2.7-4.2-4.2 2.7-4.6a13.6 13.6 0 01-1.8-4.4L2.2 29.8v-6l5.2-1.3a13.6 13.6 0 011.8-4.4l-2.7-4.6 4.2-4.2 4.6 2.7a13.6 13.6 0 014.4-1.8L21 5z"
      transform="translate(0 -1.5) scale(0.96) translate(1 1)"
      fill="#094a99"
      fillOpacity="0.45"
    />
    <path
      d="M21 4h6l1.2 4.8a13.2 13.2 0 014.2 1.7l4.4-2.5 4.2 4.2-2.5 4.4a13.2 13.2 0 011.7 4.2L45 22v6l-4.8 1.2a13.2 13.2 0 01-1.7 4.2l2.5 4.4-4.2 4.2-4.4-2.5a13.2 13.2 0 01-4.2 1.7L27 46h-6l-1.2-4.8a13.2 13.2 0 01-4.2-1.7l-4.4 2.5-4.2-4.2 2.5-4.4a13.2 13.2 0 01-1.7-4.2L3 28v-6l4.8-1.2a13.2 13.2 0 011.7-4.2L7 12.2 11.2 8l4.4 2.5a13.2 13.2 0 014.2-1.7L21 4z"
      fill="url(#gb-grad)"
      stroke="#0c5bb5"
      strokeWidth="2"
      strokeLinejoin="round"
    />
    <circle cx="24" cy="25" r="7.5" fill="#1783fa" stroke="#0c5bb5" strokeWidth="2" />
    <circle cx="24" cy="25" r="3.6" fill="#78d4ff" fillOpacity="0.6" />
  </svg>
);

/** Chunky 3D Pause / Play symbol for conveyor timer toggle */
export const PauseBarsIcon: React.FC<IconProps & { paused?: boolean }> = ({
  size = 30,
  paused = false,
  className,
}) =>
  paused ? (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <path d="M15 10l23 14-23 14V10z" transform="translate(0 2.5)" fill="#8f4500" fillOpacity="0.5" />
      <path
        d="M15 10l23 14-23 14V10z"
        fill="#ffffff"
        stroke="#b55b00"
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
      <path d="M18 14.5l14 8.5-14 3V14.5z" fill="#fff7d6" fillOpacity="0.65" />
    </svg>
  ) : (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="pb-bar" x1="12" y1="8" x2="36" y2="40" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#4cc4ff" />
          <stop offset="100%" stopColor="#0f6ee6" />
        </linearGradient>
      </defs>
      <rect x="11" y="10" width="9.5" height="30" rx="4.5" fill="#0b4699" fillOpacity="0.28" />
      <rect x="27.5" y="10" width="9.5" height="30" rx="4.5" fill="#0b4699" fillOpacity="0.28" />
      <rect x="11" y="8" width="9.5" height="29" rx="4.5" fill="url(#pb-bar)" stroke="#0d52b0" strokeWidth="2" />
      <rect x="27.5" y="8" width="9.5" height="29" rx="4.5" fill="url(#pb-bar)" stroke="#0d52b0" strokeWidth="2" />
      <rect x="13.2" y="10.5" width="3" height="14" rx="1.5" fill="#ffffff" fillOpacity="0.65" />
      <rect x="29.7" y="10.5" width="3" height="14" rx="1.5" fill="#ffffff" fillOpacity="0.65" />
    </svg>
  );

/** Illustrated 3D Toy Mallet Hammer with sparkle accent */
export const MalletHammerIcon: React.FC<IconProps> = ({ size = 38, className }) => (
  <svg width={size} height={size} viewBox="0 0 56 56" fill="none" className={className} aria-hidden="true">
    <defs>
      <linearGradient id="mh-head" x1="16" y1="8" x2="40" y2="28" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#ff6bb8" />
        <stop offset="55%" stopColor="#e61f75" />
        <stop offset="100%" stopColor="#a80a4e" />
      </linearGradient>
      <linearGradient id="mh-cap" x1="10" y1="12" x2="22" y2="30" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#ffe36e" />
        <stop offset="100%" stopColor="#e68f00" />
      </linearGradient>
      <linearGradient id="mh-wood" x1="20" y1="26" x2="46" y2="52" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#ffcf7d" />
        <stop offset="55%" stopColor="#d98732" />
        <stop offset="100%" stopColor="#994f14" />
      </linearGradient>
    </defs>
    <g transform="rotate(-12 28 28)">
      {/* Wooden Handle */}
      <path
        d="M27 25L44 45.5C45.8 47.7 45.3 50.8 43 52.3C40.7 53.8 37.6 53.2 36 51L21 29.5L27 25Z"
        fill="#662e06"
        transform="translate(0 2)"
        fillOpacity="0.3"
      />
      <path
        d="M27 25L44 45.5C45.8 47.7 45.3 50.8 43 52.3C40.7 53.8 37.6 53.2 36 51L21 29.5L27 25Z"
        fill="url(#mh-wood)"
        stroke="#7a3709"
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
      <line x1="27.5" y1="31" x2="38.5" y2="45" stroke="#ffeac2" strokeWidth="2.2" strokeLinecap="round" strokeOpacity="0.65" />

      {/* Mallet Head */}
      <rect
        x="11"
        y="9"
        width="30"
        height="19"
        rx="6"
        transform="rotate(-28 26 18.5)"
        fill="url(#mh-head)"
        stroke="#7a0739"
        strokeWidth="2.4"
      />
      {/* Left & Right Gold End Caps */}
      <ellipse
        cx="13.5"
        cy="25"
        rx="5.2"
        ry="9.5"
        transform="rotate(-28 13.5 25)"
        fill="url(#mh-cap)"
        stroke="#8f4c00"
        strokeWidth="2"
      />
      <ellipse
        cx="38"
        cy="12"
        rx="4.6"
        ry="8.8"
        transform="rotate(-28 38 12)"
        fill="#ff9ad0"
        stroke="#7a0739"
        strokeWidth="2"
      />
      {/* Specular shine */}
      <path d="M18 17.5L31 10.5" stroke="#ffffff" strokeWidth="3.2" strokeLinecap="round" strokeOpacity="0.72" />
    </g>
    {/* Action sparkle star */}
    <path
      d="M47 31l1.7 3.8 3.8 1.7-3.8 1.7L47 42l-1.7-3.8-3.8-1.7 3.8-1.7L47 31z"
      fill="#ffde3b"
      stroke="#b87300"
      strokeWidth="1.2"
      strokeLinejoin="round"
    />
  </svg>
);

/** Illustrated 3D glossy dual-crossover Shuffle Arrows icon */
export const ShuffleArrowsIcon: React.FC<IconProps> = ({ size = 38, className }) => (
  <svg width={size} height={size} viewBox="0 0 56 56" fill="none" className={className} aria-hidden="true">
    <defs>
      <linearGradient id="sa-top" x1="8" y1="14" x2="48" y2="38" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#ffe14a" />
        <stop offset="55%" stopColor="#ff9a14" />
        <stop offset="100%" stopColor="#eb5e00" />
      </linearGradient>
      <linearGradient id="sa-bot" x1="8" y1="40" x2="48" y2="14" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#56e06a" />
        <stop offset="100%" stopColor="#129e38" />
      </linearGradient>
    </defs>
    {/* Shadow */}
    <g opacity="0.24" transform="translate(0 3)">
      <path d="M8 17H18L36 39H43" stroke="#7d3200" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M8 39H18L36 17H43" stroke="#0b541f" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" />
    </g>
    {/* Orange sweeping arrow */}
    <path
      d="M8 17H18C22 17 24.5 21 27.8 25.5L32.8 32.5C35.2 35.8 37.2 38 41 38H44"
      stroke="#963900"
      strokeWidth="10.2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M8 17H18C22 17 24.5 21 27.8 25.5L32.8 32.5C35.2 35.8 37.2 38 41 38H44"
      stroke="url(#sa-top)"
      strokeWidth="6.4"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M38 30.5L49 38L38 45.5V30.5Z"
      fill="url(#sa-top)"
      stroke="#963900"
      strokeWidth="2.2"
      strokeLinejoin="round"
    />

    {/* Emerald crossing arrow on top */}
    <path
      d="M8 39H18C22 39 24.5 35 27.8 30.5L32.8 23.5C35.2 20.2 37.2 18 41 18H44"
      stroke="#095e20"
      strokeWidth="10.2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M8 39H18C22 39 24.5 35 27.8 30.5L32.8 23.5C35.2 20.2 37.2 18 41 18H44"
      stroke="url(#sa-bot)"
      strokeWidth="6.4"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M38 10.5L49 18L38 25.5V10.5Z"
      fill="url(#sa-bot)"
      stroke="#095e20"
      strokeWidth="2.2"
      strokeLinejoin="round"
    />
    {/* Crisp highlights */}
    <path d="M10 15.2H17.5" stroke="#fff7c2" strokeWidth="2.2" strokeLinecap="round" strokeOpacity="0.8" />
    <path d="M10 37.2H17.5" stroke="#c7ffd0" strokeWidth="2.2" strokeLinecap="round" strokeOpacity="0.8" />
  </svg>
);

/** Illustrated 3D glossy sky-blue Undo Return Arrow icon */
export const UndoArcIcon: React.FC<IconProps> = ({ size = 38, className }) => (
  <svg width={size} height={size} viewBox="0 0 56 56" fill="none" className={className} aria-hidden="true">
    <defs>
      <linearGradient id="ua-grad" x1="12" y1="12" x2="46" y2="44" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#63d6ff" />
        <stop offset="55%" stopColor="#198cff" />
        <stop offset="100%" stopColor="#0a54bf" />
      </linearGradient>
    </defs>
    {/* Drop shadow */}
    <path
      d="M21 21H33.5C41 21 46 26.2 46 33.2C46 40.2 41 44.5 33.5 44.5H20"
      transform="translate(0 3)"
      stroke="#0a3b8a"
      strokeWidth="10"
      strokeLinecap="round"
      strokeOpacity="0.25"
    />
    {/* Main curved shaft */}
    <path
      d="M21 20H33C40.5 20 45.5 25 45.5 32.2C45.5 39.4 40.5 44 33 44H21"
      stroke="#083d8f"
      strokeWidth="11.2"
      strokeLinecap="round"
    />
    <path
      d="M21 20H33C40.5 20 45.5 25 45.5 32.2C45.5 39.4 40.5 44 33 44H21"
      stroke="url(#ua-grad)"
      strokeWidth="7.2"
      strokeLinecap="round"
    />
    {/* Arrow head */}
    <path
      d="M23.5 10.5L8.5 20L23.5 29.5V10.5Z"
      fill="url(#ua-grad)"
      stroke="#083d8f"
      strokeWidth="2.4"
      strokeLinejoin="round"
    />
    {/* Glossy white specular ridge */}
    <path d="M22.5 18.2H33C38.5 18.2 42.2 21.5 43.2 26.2" stroke="#dcf6ff" strokeWidth="2.2" strokeLinecap="round" strokeOpacity="0.85" />
    <path d="M21 13.8L13.5 18.5" stroke="#ffffff" strokeWidth="2" strokeLinecap="round" strokeOpacity="0.7" />
  </svg>
);

/** Chunky 3D glossy Golden Trophy Cup icon for Ranks & Win Screen */
export const TrophyCupIcon: React.FC<IconProps> = ({ size = 34, className }) => (
  <svg width={size} height={size} viewBox="0 0 56 56" fill="none" className={className} aria-hidden="true">
    <defs>
      <linearGradient id="tc-gold" x1="12" y1="6" x2="44" y2="48" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#fff380" />
        <stop offset="48%" stopColor="#ffb314" />
        <stop offset="100%" stopColor="#cc6200" />
      </linearGradient>
    </defs>
    {/* Handles */}
    <path d="M16 14H10C8 14 7 16 7 18.5C7 24 11 28 16.5 28.5" stroke="#cc6200" strokeWidth="5.5" strokeLinecap="round" />
    <path d="M16 14H10C8 14 7 16 7 18.5C7 24 11 28 16.5 28.5" stroke="#ffd84d" strokeWidth="2.8" strokeLinecap="round" />
    <path d="M40 14H46C48 14 49 16 49 18.5C49 24 45 28 39.5 28.5" stroke="#cc6200" strokeWidth="5.5" strokeLinecap="round" />
    <path d="M40 14H46C48 14 49 16 49 18.5C49 24 45 28 39.5 28.5" stroke="#ffd84d" strokeWidth="2.8" strokeLinecap="round" />
    {/* Base & Stem */}
    <rect x="23" y="34" width="10" height="9" rx="2" fill="#d97200" stroke="#8f4200" strokeWidth="2" />
    <rect x="16" y="42" width="24" height="8" rx="4" fill="url(#tc-gold)" stroke="#8f4200" strokeWidth="2.2" />
    {/* Cup Body */}
    <path
      d="M15 9H41V22C41 30.2 35.2 36.5 28 36.5C20.8 36.5 15 30.2 15 22V9Z"
      fill="url(#tc-gold)"
      stroke="#8f4200"
      strokeWidth="2.4"
      strokeLinejoin="round"
    />
    {/* Glossy Star & Specular Ridge */}
    <path d="M28 15L30.2 19.6L35.2 20.3L31.6 23.8L32.4 28.8L28 26.4L23.6 28.8L24.4 23.8L20.8 20.3L25.8 19.6L28 15Z" fill="#fff9cf" stroke="#b35b00" strokeWidth="1.2" strokeLinejoin="round" />
    <path d="M19.5 13V21.5" stroke="#ffffff" strokeWidth="3" strokeLinecap="round" strokeOpacity="0.6" />
  </svg>
);

/** Chunky 3D glossy Calendar / Gift badge icon for Daily Rewards */
export const CalendarGiftIcon: React.FC<IconProps> = ({ size = 34, className }) => (
  <svg width={size} height={size} viewBox="0 0 56 56" fill="none" className={className} aria-hidden="true">
    <defs>
      <linearGradient id="cg-top" x1="8" y1="10" x2="48" y2="24" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#ff7b47" />
        <stop offset="100%" stopColor="#e63922" />
      </linearGradient>
    </defs>
    {/* Extruded Card Base */}
    <rect x="8" y="13" width="40" height="36" rx="10" fill="#d97b24" />
    <rect x="8" y="11" width="40" height="35" rx="10" fill="#fff8eb" stroke="#a64b00" strokeWidth="2.4" />
    {/* Coral Ribbon Header */}
    <path d="M9.5 21C9.5 15.8 13.5 12 18 12H38C42.5 12 46.5 15.8 46.5 21V23H9.5V21Z" fill="url(#cg-top)" />
    {/* Binding Rings */}
    <rect x="17" y="6" width="5.5" height="10" rx="2.75" fill="#ffd94a" stroke="#994b00" strokeWidth="2" />
    <rect x="33.5" y="6" width="5.5" height="10" rx="2.75" fill="#ffd94a" stroke="#994b00" strokeWidth="2" />
    {/* Center Glossy Star */}
    <path d="M28 26.5L30.4 31.4L35.8 32.2L31.9 36L32.8 41.3L28 38.8L23.2 41.3L24.1 36L20.2 32.2L25.6 31.4L28 26.5Z" fill="#ffad14" stroke="#b35e00" strokeWidth="1.5" strokeLinejoin="round" />
    <path d="M15 15.5H26" stroke="#ffffff" strokeWidth="2.2" strokeLinecap="round" strokeOpacity="0.6" />
  </svg>
);

/** Chunky 3D glossy Sky-Blue Shopping Bag icon */
export const ShoppingBagIcon: React.FC<IconProps> = ({ size = 34, className }) => (
  <svg width={size} height={size} viewBox="0 0 56 56" fill="none" className={className} aria-hidden="true">
    <defs>
      <linearGradient id="sb-body" x1="10" y1="18" x2="46" y2="48" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#5ed3ff" />
        <stop offset="55%" stopColor="#148eff" />
        <stop offset="100%" stopColor="#0a52c2" />
      </linearGradient>
    </defs>
    {/* Handle */}
    <path d="M19 20V16C19 11 23 7 28 7C33 7 37 11 37 16V20" stroke="#ffd84d" strokeWidth="5" strokeLinecap="round" />
    <path d="M19 20V16C19 11 23 7 28 7C33 7 37 11 37 16V20" stroke="#995b00" strokeWidth="1.8" strokeLinecap="round" />
    {/* Bag Body */}
    <path d="M12 19H44L47 46C47 48.2 45.2 50 43 50H13C10.8 50 9 48.2 9 46L12 19Z" fill="url(#sb-body)" stroke="#073d94" strokeWidth="2.4" strokeLinejoin="round" />
    {/* Gold Coin Seal */}
    <circle cx="28" cy="34.5" r="8.5" fill="#ffc414" stroke="#995800" strokeWidth="2" />
    <path d="M28 29.5L29.6 32.8L33.2 33.3L30.6 35.8L31.2 39.4L28 37.7L24.8 39.4L25.4 35.8L22.8 33.3L26.4 32.8L28 29.5Z" fill="#fff8c4" />
    <path d="M16 23L14.5 40" stroke="#ffffff" strokeWidth="2.8" strokeLinecap="round" strokeOpacity="0.52" />
  </svg>
);

/** Chunky 3D glossy Rainbow Prism Palette icon for Skins & Themes */
export const PaletteSparkIcon: React.FC<IconProps> = ({ size = 34, className }) => (
  <svg width={size} height={size} viewBox="0 0 56 56" fill="none" className={className} aria-hidden="true">
    <defs>
      <linearGradient id="ps-base" x1="10" y1="8" x2="46" y2="48" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#c782ff" />
        <stop offset="55%" stopColor="#8533f5" />
        <stop offset="100%" stopColor="#5212b8" />
      </linearGradient>
    </defs>
    <polygon points="28,6 47,17 47,39 28,50 9,39 9,17" fill="#3a0882" transform="translate(0 2.5)" />
    <polygon points="28,5 47,16 47,38 28,49 9,38 9,16" fill="url(#ps-base)" stroke="#ffffff" strokeWidth="2.4" strokeLinejoin="round" />
    {/* Candy paint dots */}
    <circle cx="28" cy="15.5" r="4.5" fill="#ffd924" stroke="#9c6c00" strokeWidth="1.2" />
    <circle cx="38" cy="23.5" r="4.5" fill="#ff3b52" stroke="#8a0a1e" strokeWidth="1.2" />
    <circle cx="18" cy="23.5" r="4.5" fill="#2bd94c" stroke="#0c731c" strokeWidth="1.2" />
    <circle cx="22.5" cy="36" r="4.5" fill="#26c9ff" stroke="#055e99" strokeWidth="1.2" />
    <circle cx="34.5" cy="36" r="4.5" fill="#ff9614" stroke="#994b00" strokeWidth="1.2" />
  </svg>
);

/** Chunky 3D glossy Flame icon for streaks & challenge callouts */
export const FlameBurstIcon: React.FC<IconProps> = ({ size = 24, className }) => (
  <svg width={size} height={size} viewBox="0 0 40 40" fill="none" className={className} aria-hidden="true">
    <defs>
      <linearGradient id="fb-outer" x1="20" y1="4" x2="20" y2="36" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#ffdb38" />
        <stop offset="52%" stopColor="#ff7314" />
        <stop offset="100%" stopColor="#d91c1c" />
      </linearGradient>
    </defs>
    <path
      d="M21.5 4C22.2 10.2 28.5 14.2 30.8 20.5C33.4 27.6 28.8 36 20 36C11.8 36 7 28.4 9.5 21C10.8 17 13.5 14.2 14.5 10.5C16.2 12.8 17.5 14.8 17.5 17C19.8 13.5 21 9 21.5 4Z"
      fill="url(#fb-outer)"
      stroke="#8c1208"
      strokeWidth="2"
      strokeLinejoin="round"
    />
    <path
      d="M20.5 18C23.5 21 25.2 24.4 24.6 28C24 31.2 21.8 33 19.6 33C16.8 33 14.8 30.6 15.2 27.4C15.6 24.2 18.2 21.5 20.5 18Z"
      fill="#fff385"
    />
  </svg>
);

/** Chunky 3D glossy PvP Duel Lightning Shield icon */
export const PvpSwordsIcon: React.FC<IconProps> = ({ size = 20, className }) => (
  <svg width={size} height={size} viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
    <path d="M18 3L31 8.5V18.5C31 25.8 25.5 31.2 18 33.5C10.5 31.2 5 25.8 5 18.5V8.5L18 3Z" fill="#ffd138" stroke="#662b00" strokeWidth="2.2" strokeLinejoin="round" />
    <path d="M19.5 8L11.5 20H17.5L16.2 28L24.5 16H18.5L19.5 8Z" fill="#ff3b52" stroke="#660718" strokeWidth="1.5" strokeLinejoin="round" />
  </svg>
);

/** Dramatic Fiery Spiked Crest Emblem for the Hard Level! splash (matches Reference Screen 4!) */
export const HardLevelCrestIcon: React.FC<IconProps> = ({ size = 98, className }) => (
  <svg width={size} height={size} viewBox="0 0 120 120" fill="none" className={className} aria-hidden="true">
    <defs>
      <radialGradient id="hlc-fire" cx="50%" cy="55%" r="48%">
        <stop offset="0%" stopColor="#fff078" />
        <stop offset="48%" stopColor="#ff6a00" />
        <stop offset="100%" stopColor="#b5091d" stopOpacity="0" />
      </radialGradient>
      <linearGradient id="hlc-metal" x1="30" y1="18" x2="90" y2="100" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#ff6b6b" />
        <stop offset="50%" stopColor="#422230" />
        <stop offset="100%" stopColor="#1b0e17" />
      </linearGradient>
    </defs>
    {/* Fiery Glow Burst */}
    <circle cx="60" cy="60" r="56" fill="url(#hlc-fire)" />
    {/* Crossed Flame Spikes */}
    <path d="M60 6L71 28L96 18L84 42L112 52L87 68L102 92L75 86L60 112L45 86L18 92L33 68L8 52L36 42L24 18L49 28L60 6Z" fill="#ff8400" stroke="#7a0d00" strokeWidth="3" strokeLinejoin="round" />
    {/* Armored Shield Crest */}
    <polygon points="60,18 90,34 86,74 60,96 34,74 30,34" fill="url(#hlc-metal)" stroke="#ffd670" strokeWidth="4" strokeLinejoin="round" />
    {/* Glossy Faceted Ruby/Flame Core Gem */}
    <polygon points="60,30 78,45 73,72 60,82 47,72 42,45" fill="#ff2e4c" stroke="#fff3c4" strokeWidth="2.4" strokeLinejoin="round" />
    <polygon points="60,30 78,45 60,55 42,45" fill="#ff8aa0" fillOpacity="0.65" />
    {/* Bolt Eyes / Fierce Highlight */}
    <path d="M62 40L51 58H59L57 72L69 54H61L62 40Z" fill="#fff275" stroke="#8f2400" strokeWidth="1.5" strokeLinejoin="round" />
  </svg>
);
