/** Where the employee's light or dark choice is kept on this device. */
export const THEME_STORAGE_KEY = "ash-theme";

export type Theme = "light" | "dark";

/**
 * Runs in <head> before the page paints, so a dark page never flashes white.
 * A saved choice wins; with none, the device setting decides and is followed
 * when it changes.
 */
export const themeScript = `(function(){try{var k=${JSON.stringify(THEME_STORAGE_KEY)},m=window.matchMedia("(prefers-color-scheme: dark)");function a(){var s=localStorage.getItem(k);document.documentElement.classList.toggle("dark",s?s==="dark":m.matches)}a();m.addEventListener("change",a);window.addEventListener("storage",function(e){if(e.key===k)a()})}catch(e){}})();`;

export function isDarkTheme() {
  return document.documentElement.classList.contains("dark");
}

/** Saves the choice on this device and applies it at once. */
export function setTheme(theme: Theme) {
  try {
    localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // Private browsing can refuse storage; the page still switches.
  }
  document.documentElement.classList.toggle("dark", theme === "dark");
}
