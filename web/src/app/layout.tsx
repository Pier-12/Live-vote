import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "LiveVote",
  description: "Sondages et votes en temps réel pour tes cours et événements",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr">
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
