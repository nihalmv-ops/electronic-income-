export const colors = {
  bg: '#09090b', // Zinc 950 - Obsidian Black
  bgDeep: '#000000',
  surface: '#18181b', // Zinc 900
  surfaceElevated: '#27272a', // Zinc 800
  surfaceSoft: '#121215',
  border: '#27272a',
  borderStrong: '#3f3f46',

  accent: '#facc15', // Electric Yellow 400
  accentStrong: '#eab308', // Yellow 500
  accentSoft: 'rgba(250, 204, 21, 0.14)',
  accentBorder: 'rgba(250, 204, 21, 0.35)',
  accentText: '#09090b', // Dark text on Yellow

  text: '#fafafa',
  textSecondary: '#a1a1aa',
  textMuted: '#71717a',

  success: '#34d399',
  successBg: 'rgba(52, 211, 153, 0.14)',
  successBorder: 'rgba(52, 211, 153, 0.35)',

  danger: '#fb7185',
  dangerBg: 'rgba(251, 113, 133, 0.14)',
  dangerBorder: 'rgba(251, 113, 133, 0.35)',

  warning: '#fbbf24',
  warningBg: 'rgba(251, 191, 36, 0.14)',
  warningBorder: 'rgba(251, 191, 36, 0.35)',

  info: '#38bdf8',
  infoBg: 'rgba(56, 189, 248, 0.14)',
  infoBorder: 'rgba(56, 189, 248, 0.35)',
} as const;

export const radius = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  full: 9999,
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
} as const;
