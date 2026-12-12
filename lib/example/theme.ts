/** localStorage key of the theme of the example page ('light' | 'dark'; missing: system) */
export const themeStorageKey = 'swisstaxcalculator-theme';

/** Sets data-theme on <html> before the first paint, from the stored choice */
export const themeBootScript = `try{var t=localStorage.getItem('${themeStorageKey}');if(t==='dark'||t==='light')document.documentElement.dataset.theme=t}catch(e){}`;
