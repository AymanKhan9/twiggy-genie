import type { Metadata, Viewport } from "next";
import { Anek_Latin } from "next/font/google";
import "./globals.css";

const anek = Anek_Latin({ subsets: ["latin", "latin-ext"], axes: ["wdth"], variable: "--font-anek" });

export const metadata: Metadata = {
  title: "Twiggy Genie",
  description: "Order food by chat, or from any AI assistant over MCP.",
};

export const viewport: Viewport = { themeColor: "#12503b" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={anek.variable}>
      <body>{children}</body>
    </html>
  );
}
