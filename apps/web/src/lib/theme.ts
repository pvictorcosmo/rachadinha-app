/**
 * Claro, Escuro or Automático (follows the phone). The choice lives in this browser (localStorage);
 * index.html applies it before the first paint so the screen never flashes white at night.
 */
export type ThemeChoice = 'auto' | 'light' | 'dark';

const KEY = 'rch-tema';
const media = () => window.matchMedia('(prefers-color-scheme: dark)');

export function readTheme(): ThemeChoice {
  try {
    const value = localStorage.getItem(KEY);
    return value === 'light' || value === 'dark' ? value : 'auto';
  } catch {
    return 'auto';
  }
}

export function applyTheme(choice: ThemeChoice = readTheme()) {
  const dark = choice === 'dark' || (choice === 'auto' && media().matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#0B1D19' : '#12332C');
}

export function saveTheme(choice: ThemeChoice) {
  try {
    if (choice === 'auto') localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, choice);
  } catch {
    // Private mode: the choice lasts until the page closes.
  }
  applyTheme(choice);
}

/** Keeps "Automático" in sync when the phone switches between day and night. */
export function watchSystemTheme() {
  media().addEventListener('change', () => {
    if (readTheme() === 'auto') applyTheme('auto');
  });
}
