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

const THEME_SCRIPT = `
try {
  var t = localStorage.getItem('tb-theme') === 'light' ? 'light' : 'dark';
  document.documentElement.setAttribute('data-theme', t);
  document.querySelector('meta[name="theme-color"]').setAttribute('content', t === 'light' ? '${THEME_COLORS.light}' : '${THEME_COLORS.dark}');
} catch(e) {}
`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ru" data-theme="dark">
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
