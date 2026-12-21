import type { Metadata, Viewport } from "next";
import { Fraunces, Inter, JetBrains_Mono } from "next/font/google";
import { Header } from "@/components/Header";
import { THEME_SCRIPT } from "@/components/ThemeToggle";
import "./globals.css";

const fraunces = Fraunces({ subsets: ["latin"], variable: "--font-fraunces", display: "swap" });
const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });
const jetbrains = JetBrains_Mono({ subsets: ["latin"], variable: "--font-jetbrains", display: "swap" });

export const metadata: Metadata = {
  title: { default: "Carnet IA — recherche & apprentissage", template: "%s · Carnet IA" },
  description:
    "Interroger la recherche récente en IA avec des réponses sourcées, et apprendre ou réviser les notions clés : agents, self-supervised learning, transformers…",
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f5efe4" },
    { media: "(prefers-color-scheme: dark)", color: "#111316" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="fr"
      data-theme="light"
      suppressHydrationWarning
      className={`${fraunces.variable} ${inter.variable} ${jetbrains.variable}`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body className="relative min-h-dvh">
        <div className="relative z-10 flex min-h-dvh flex-col">
          <Header />
          <main className="flex-1">{children}</main>
          <footer className="border-t border-line/70 py-6 text-center text-xs text-muted">
            Sources : arXiv, Hugging Face Daily Papers, OpenAlex · Réponses générées par IA, à vérifier dans les
            articles cités.
          </footer>
        </div>
      </body>
    </html>
  );
}
