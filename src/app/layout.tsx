import type { Metadata, Viewport } from "next";
import { Anek_Latin, Geist } from "next/font/google";
import "./globals.css";
import "./menu.css";

const geist = Geist({ subsets: ["latin"], variable: "--font-geist" });
const anek = Anek_Latin({ subsets: ["latin"], axes: ["wdth"], variable: "--font-anek" });

export const metadata: Metadata = {
  title: "Twiggy Genie",
  description: "Say what you are craving. Genie fills the cart, follows your diet, allergies and budget, and orders only when you say yes.",
};

export const viewport: Viewport = {
  themeColor: "#fffdf6",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={anek.variable + " " + geist.variable}>
      <body>{children}</body>
    </html>
  );
}
