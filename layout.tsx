// app/layout.tsx
import "./globals.css";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Ремонт — учёт расходов",
  description: "Supabase + Next.js (статический экспорт)",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ru">
      <head>
        {/* критично для мобилок */}
        <meta name="viewport" content="width=device-width, initial-scale=1" />
      </head>
      <body>
        {/* общий контейнер, чтобы задать макс. ширину и отступы */}
        <div className="app-container">{children}</div>
      </body>
    </html>
  );
}
