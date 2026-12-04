/**
 * Light and dark theme of the map pages: follows the system until the user toggles, the
 * choice is kept in localStorage (no cookie). The attribute data-theme on <html> is set by an
 * inline script before the first paint (see layouts/karte.vue), so there is no flash.
 */
const STORAGE_KEY = 'sk-theme';

export type KarteTheme = 'light' | 'dark';

/** Runs in <head>: must not depend on anything else */
export const themeBootScript = `(function(){try{var t=localStorage.getItem('${STORAGE_KEY}');if(t!=='light'&&t!=='dark')t=matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';document.documentElement.setAttribute('data-theme',t)}catch(e){document.documentElement.setAttribute('data-theme','light')}})()`;

export const useKarteTheme = () => {
  const theme = useState<KarteTheme>('karte-theme', () => 'light');

  const apply = (value: KarteTheme) => {
    theme.value = value;
    document.documentElement.setAttribute('data-theme', value);
  };

  const stored = (): KarteTheme | undefined => {
    try {
      const value = localStorage.getItem(STORAGE_KEY);
      return value === 'light' || value === 'dark' ? value : undefined;
    } catch {
      return undefined;
    }
  };

  onMounted(() => {
    const system = window.matchMedia('(prefers-color-scheme: dark)');
    apply(stored() ?? (system.matches ? 'dark' : 'light'));
    const onSystem = () => {
      if (!stored()) apply(system.matches ? 'dark' : 'light');
    };
    system.addEventListener('change', onSystem);
    onBeforeUnmount(() => system.removeEventListener('change', onSystem));
  });

  const toggle = () => {
    const next = theme.value === 'dark' ? 'light' : 'dark';
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // private mode: the choice lasts until the page is closed
    }
    apply(next);
  };

  return { theme, toggle };
};
