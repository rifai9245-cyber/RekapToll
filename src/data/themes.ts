import { ThemeDefinition } from '../types/rekap';

export const APP_THEMES: ThemeDefinition[] = [
  {
    id: 'clean-light',
    name: 'Kertas Bersih',
    subtitle: 'Putih terang & biru kobalt',
    isDark: false,
    swatches: {
      canvas: '#f8f9fb',
      surface: '#ffffff',
      accent: '#2563eb',
      ink: '#0f172a',
    },
  },
  {
    id: 'slate-dark',
    name: 'Malam Slate',
    subtitle: 'Gelap kontras & biru langit',
    isDark: true,
    swatches: {
      canvas: '#0b1120',
      surface: '#111827',
      accent: '#38bdf8',
      ink: '#f1f5f9',
    },
  },
  {
    id: 'corporate-navy',
    name: 'Korporat Navy',
    subtitle: 'Biru laut & abu finansial',
    isDark: false,
    swatches: {
      canvas: '#f2f4f8',
      surface: '#ffffff',
      accent: '#1e3a5f',
      ink: '#102138',
    },
  },
  {
    id: 'emerald-bank',
    name: 'Zamrud Bank',
    subtitle: 'Hijau zamrud & putih bersih',
    isDark: false,
    swatches: {
      canvas: '#f4f7f6',
      surface: '#ffffff',
      accent: '#047857',
      ink: '#0d211a',
    },
  },
  {
    id: 'swiss-mono',
    name: 'Minimalis Mono',
    subtitle: 'Hitam arsitektural & abu netral',
    isDark: false,
    swatches: {
      canvas: '#f4f4f5',
      surface: '#ffffff',
      accent: '#18181b',
      ink: '#111113',
    },
  },
];
