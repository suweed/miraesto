import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { DEFAULT_THEME_ID, getThemePalette, THEME_CATALOG } from '../themes';

export const LIGHT_THEME = getThemePalette(DEFAULT_THEME_ID, 'light');
export const DARK_THEME = getThemePalette(DEFAULT_THEME_ID, 'dark');

const ThemeContext = createContext({
  themeId: DEFAULT_THEME_ID,
  themeMode: 'light',
  isDark: false,
  colors: LIGHT_THEME,
  setThemeId: () => {},
  setThemeMode: () => {},
  toggleTheme: () => {},
});

export function ThemeProvider({
  initialThemeId = DEFAULT_THEME_ID,
  initialMode = 'light',
  onChangeThemeId,
  onChangeMode,
  children,
}) {
  const normalizeId = (id) => (THEME_CATALOG[id] ? id : DEFAULT_THEME_ID);
  const [themeId, setThemeIdState] = useState(() => normalizeId(initialThemeId));
  const [themeMode, setModeState] = useState(
    initialMode === 'dark' ? 'dark' : 'light'
  );

  useEffect(() => {
    setThemeIdState(normalizeId(initialThemeId));
  }, [initialThemeId]);

  useEffect(() => {
    setModeState(initialMode === 'dark' ? 'dark' : 'light');
  }, [initialMode]);

  const setThemeId = (nextId) => {
    const normalized = normalizeId(nextId);
    setThemeIdState(normalized);
    if (onChangeThemeId) onChangeThemeId(normalized);
  };

  const setThemeMode = (nextMode) => {
    const normalized = nextMode === 'dark' ? 'dark' : 'light';
    setModeState(normalized);
    if (onChangeMode) onChangeMode(normalized);
  };

  const toggleTheme = () => {
    setThemeMode(themeMode === 'dark' ? 'light' : 'dark');
  };

  const value = useMemo(
    () => ({
      themeId,
      themeMode,
      isDark: themeMode === 'dark',
      colors: getThemePalette(themeId, themeMode),
      setThemeId,
      setThemeMode,
      toggleTheme,
    }),
    [themeId, themeMode]
  );

  return (
    <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}
