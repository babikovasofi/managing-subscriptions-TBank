// Must match --surface-page in globals.css so the browser status bar blends with the page.
export const THEME_COLORS = { dark: "#000000", light: "#F6F7F8" } as const;

export function syncThemeColor(theme: "light" | "dark"): void {
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", THEME_COLORS[theme]);
}
