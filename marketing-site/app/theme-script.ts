export const THEME_STORAGE_KEY = "caprover.theme";
export const HOMEPAGE_DEFAULT_THEME = "dark";

export function createThemeInitScript(homepagePaths: string[]) {
  return String.raw`(() => {
  let stored = null;
  try {
    stored = localStorage.getItem(${JSON.stringify(THEME_STORAGE_KEY)});
  } catch {}
  const path = window.location.pathname.replace(/\/(?:index\.html)?$/, "");
  let theme = stored;
  if (theme !== "dark" && theme !== "light") {
    theme = ${JSON.stringify(homepagePaths)}.includes(path)
      ? ${JSON.stringify(HOMEPAGE_DEFAULT_THEME)}
      : window.matchMedia?.("(prefers-color-scheme: dark)").matches
        ? "dark"
        : "light";
  }
  document.documentElement.dataset.theme = theme;
  document.documentElement.style.colorScheme = theme;
})();`;
}
