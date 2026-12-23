/**
 * Below are the colors that are used in the app. The colors are defined in the light and dark mode.
 * There are many other ways to style your app. For example, [Nativewind](https://www.nativewind.dev/), [Tamagui](https://tamagui.dev/), [unistyles](https://reactnativeunistyles.vercel.app), etc.
 */

import '@/global.css';

import { Platform } from 'react-native';

export const Colors = {
  light: {
    text: '#2b211b',
    background: '#fff5eb',
    backgroundElement: '#fffaf5',
    backgroundSelected: '#ffead8',
    textSecondary: '#6f6259',
    surface: '#fffaf5',
    surfaceAlt: '#fff1e3',
    border: '#f0dfce',
    divider: '#f4e7da',
    muted: '#8a7c72',
    sidebar: '#21160f',
    sidebarText: '#fff8f2',
    sidebarMuted: '#c4b1a2',
    sidebarActive: '#3a271b',
    primary: '#c84b00',
    primarySoft: '#ffead8',
    success: '#16A34A',
    successSoft: '#eaf8ef',
    danger: '#EF4444',
    dangerSoft: '#fff0f0',
    warning: '#d97706',
    warningSoft: '#fff5e8',
    info: '#0EA5E9',
    infoSoft: '#eaf7fd',
  },
  dark: {
    text: '#f7eee7',
    background: '#17110d',
    backgroundElement: '#241a14',
    backgroundSelected: '#3d281b',
    textSecondary: '#c8b7aa',
    surface: '#211812',
    surfaceAlt: '#2a1f18',
    border: '#3c2d23',
    divider: '#34271f',
    muted: '#ad9a8b',
    sidebar: '#1b120d',
    sidebarText: '#fff8f2',
    sidebarMuted: '#c4b1a2',
    sidebarActive: '#3d281b',
    primary: '#c84b00',
    primarySoft: '#452817',
    success: '#4ade80',
    successSoft: '#163323',
    danger: '#f87171',
    dangerSoft: '#3a2024',
    warning: '#fbbf24',
    warningSoft: '#392c20',
    info: '#38bdf8',
    infoSoft: '#163143',
  },
} as const;

export type AppTheme = (typeof Colors)[keyof typeof Colors];

export type ThemeColor = keyof typeof Colors.light & keyof typeof Colors.dark;

export const Fonts = Platform.select({
  ios: {
    /** iOS `UIFontDescriptorSystemDesignDefault` */
    sans: 'system-ui',
    /** iOS `UIFontDescriptorSystemDesignSerif` */
    serif: 'ui-serif',
    /** iOS `UIFontDescriptorSystemDesignRounded` */
    rounded: 'ui-rounded',
    /** iOS `UIFontDescriptorSystemDesignMonospaced` */
    mono: 'ui-monospace',
  },
  default: {
    sans: 'normal',
    serif: 'serif',
    rounded: 'normal',
    mono: 'monospace',
  },
  web: {
    sans: 'var(--font-display)',
    serif: 'var(--font-serif)',
    rounded: 'var(--font-rounded)',
    mono: 'var(--font-mono)',
  },
});

export const Spacing = {
  half: 2,
  one: 4,
  two: 8,
  three: 16,
  four: 24,
  five: 32,
  six: 64,
} as const;

export const BottomTabInset = Platform.select({ ios: 50, android: 80 }) ?? 0;
export const MaxContentWidth = 800;
