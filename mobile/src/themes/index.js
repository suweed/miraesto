import { emeraldTheme } from './emeraldTheme';
import { rubyTheme } from './rubyTheme';
import { cobaltTheme } from './cobaltTheme';

export const THEME_CATALOG = {
  emerald: emeraldTheme,
  ruby: rubyTheme,
  cobalt: cobaltTheme,
};

export const THEME_LIST = Object.values(THEME_CATALOG);

export const DEFAULT_THEME_ID = 'emerald';

export function getThemePalette(themeId = DEFAULT_THEME_ID, mode = 'light') {
  const theme = THEME_CATALOG[themeId] || THEME_CATALOG[DEFAULT_THEME_ID];
  return mode === 'dark' ? theme.dark : theme.light;
}
