import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { Colors } from '@/constants/theme';

type ColorMode = 'light' | 'dark';

type ThemeContextValue = {
  mode: ColorMode;
  toggleMode: () => void;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);
const THEME_STORAGE_KEY = 'shop-billing-color-mode';

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [preference, setPreference] = useState<ColorMode | null>(null);
  const mode = preference ?? 'light';

  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(THEME_STORAGE_KEY).then((storedMode) => {
      if (active && (storedMode === 'light' || storedMode === 'dark')) {
        setPreference(storedMode);
      }
    }).catch((error) => {
      console.error('Unable to load the saved color mode:', error);
    });

    return () => {
      active = false;
    };
  }, []);

  const toggleMode = useCallback(() => {
    const nextMode = mode === 'dark' ? 'light' : 'dark';
    setPreference(nextMode);
    AsyncStorage.setItem(THEME_STORAGE_KEY, nextMode).catch((error) => {
      console.error('Unable to save the selected color mode:', error);
    });
  }, [mode]);

  const value = useMemo(() => ({ mode, toggleMode }), [mode, toggleMode]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const context = useContext(ThemeContext);
  const theme = context?.mode ?? 'light';

  return Colors[theme];
}

export function useThemeMode() {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error('useThemeMode must be used within ThemeProvider.');
  }
  return context;
}
