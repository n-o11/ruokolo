import { db, type Theme } from '../data/database';
import { liveQuery } from 'dexie';

type Palette = 'teal' | 'botanical';
const paletteKey = 'ruokolo-appearance-palette';

export const appearance = $state<{ theme: Theme; palette: Palette; status: 'loading' | 'ready' | 'saving' | 'error' }>({
  theme: 'system',
  palette: 'teal',
  status: 'loading'
});

function applyPalette(palette: Palette) {
  appearance.palette = palette;
  document.documentElement.dataset.palette = palette;
}

export function setPalette(palette: Palette) {
  applyPalette(palette);
  try { localStorage.setItem(paletteKey, palette); } catch { /* Still usable for this visit. */ }
}

export function initializeTheme() {
  try { applyPalette(localStorage.getItem(paletteKey) === 'botanical' ? 'botanical' : 'teal'); }
  catch { applyPalette('teal'); }
  const syncPalette = (event: StorageEvent) => {
    if (event.key === paletteKey || event.key === null) applyPalette(event.newValue === 'botanical' ? 'botanical' : 'teal');
  };
  window.addEventListener('storage', syncPalette);
  const subscription = liveQuery(() => db.settings.get('preferences')).subscribe({
    next: (preferences) => {
      appearance.theme = preferences?.theme ?? 'system';
      document.documentElement.dataset.theme = appearance.theme;
      appearance.status = 'ready';
    },
    error: () => { appearance.status = 'error'; }
  });
  return () => {
    subscription.unsubscribe();
    window.removeEventListener('storage', syncPalette);
  };
}

export async function setTheme(theme: Theme) {
  appearance.status = 'saving';
  try {
    await db.updatePreferences({ theme });
    appearance.theme = theme;
    document.documentElement.dataset.theme = theme;
    appearance.status = 'ready';
  } catch {
    appearance.status = 'error';
  }
}
