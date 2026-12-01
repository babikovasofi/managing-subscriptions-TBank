import type { Metadata, Viewport } from "next";
import "./globals.css";
import { ClientProvider } from "@/lib/ClientContext";
import { NavWrapper } from "@/components/ui/NavWrapper";
import { THEME_COLORS } from "@/lib/theme";

export const metadata: Metadata = {
  title: "Управление подписками",
  description: "Т-Банк — управление подписками",
  appleWebApp: { capable: true, statusBarStyle: "black-translucent", title: "Подписки" },
  icons: { icon: "/icon-192.png", apple: "/apple-touch-icon.png" },
};

// viewportFit: "cover" makes env(safe-area-inset-*) non-zero on iPhone.
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

// Theme follows the device (prefers-color-scheme) unless the user picked one with the toggle.
const THEME_SCRIPT = `
(function () {
  var colors = { light: '${THEME_COLORS.light}', dark: '${THEME_COLORS.dark}' };
  var media = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)');
  function stored() {
    try { var v = localStorage.getItem('tb-theme'); return v === 'light' || v === 'dark' ? v : null; } catch (e) { return null; }
  }
  function apply() {
    var t = stored() || (media && !media.matches ? 'light' : 'dark');
    document.documentElement.setAttribute('data-theme', t);
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', colors[t]);
  }
  apply();
  if (media) {
    var onChange = function () { if (!stored()) apply(); };
    if (media.addEventListener) media.addEventListener('change', onChange); else if (media.addListener) media.addListener(onChange);
  }
})();
`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ru" data-theme="dark" suppressHydrationWarning>
      <head>
        <meta name="theme-color" content={THEME_COLORS.dark} />
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
        {/* Manrope хранится локально: сборка и шрифт не зависят от Google Fonts */}
        <link rel="preload" href="/fonts/manrope-cyrillic-wght-normal.woff2" as="font" type="font/woff2" crossOrigin="" />
      </head>
      <body>
        <ClientProvider>
          {children}
          <NavWrapper />
        </ClientProvider>
      </body>
    </html>
  );
}
