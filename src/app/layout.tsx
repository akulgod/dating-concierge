import type { Metadata, Viewport } from "next";
import { Figtree } from "next/font/google";
import { MaskedAnalytics } from "./analytics";
import "./globals.css";

const figtree = Figtree({ variable: "--font-figtree", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Swipe it out",
  description: "Two people swipe through activities and find what they both want to do.",
};

export const viewport: Viewport = { colorScheme: "light dark", viewportFit: "cover" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${figtree.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col">
        {children}
        <MaskedAnalytics />
      </body>
    </html>
  );
}
