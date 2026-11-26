import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque } from "next/font/google";
import { MaskedAnalytics } from "./analytics";
import "./globals.css";

const bricolage = Bricolage_Grotesque({
  variable: "--font-bricolage",
  subsets: ["latin"],
  axes: ["opsz"],
});

export const metadata: Metadata = {
  title: "Swipe it out",
  description: "Two people swipe through activities and find what they both want to do.",
};

export const viewport: Viewport = { colorScheme: "light dark", viewportFit: "cover" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${bricolage.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col">
        {children}
        <MaskedAnalytics />
      </body>
    </html>
  );
}
