/** Stored as plain text because index.html reads it before the app loads. */
const themeKey = 'hooklab_theme_preference';
export type Theme = 'default' | 'night';

export const getTheme = (): Theme =>
  document.documentElement.dataset.theme === 'night' ? 'night' : 'default';

export const setTheme = (theme: Theme): void => {
  if (theme === 'night') document.documentElement.dataset.theme = 'night';
  else delete document.documentElement.dataset.theme;
  try {
    localStorage.setItem(themeKey, theme);
  } catch {
    /* The theme still works until this tab is closed. */
  }
};
