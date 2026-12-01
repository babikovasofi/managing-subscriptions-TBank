import type { Metadata } from "next";
import "./globals.css";
import { ClientProvider } from "@/lib/ClientContext";
import { NavWrapper } from "@/components/ui/NavWrapper";

export const metadata: Metadata = {
  title: "Управление подписками",
  description: "Т-Банк — управление подписками",
};

const THEME_SCRIPT = `
try {
  var t = localStorage.getItem('tb-theme');
  document.documentElement.setAttribute('data-theme', t === 'light' ? 'light' : 'dark');
} catch(e) {}
`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ru" data-theme="dark">
      <head>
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
