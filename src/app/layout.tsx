import type { Metadata } from "next";
import { IBM_Plex_Mono, Inter, Noto_Sans_Bengali } from "next/font/google";
import "./globals.css";
import { LedgerProvider } from "@/context/LedgerContext";

const notoSansBengali = Noto_Sans_Bengali({
  subsets: ["bengali", "latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-bengali",
  display: "swap",
});

const inter = Inter({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-inter",
  display: "swap",
});

const ibmPlexMono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-ibm-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Mobile Doctor — রিপেয়ার খাতা, ওয়ারেন্টি ও ক্যাশবুক | কদমচাল বাজার, সিলেট",
  description:
    "Mobile Doctor (Kadamchal Bazar, Sylhet) — Single-owner mobile repair shop register, 4-layer anti-dispute warranty verification, cashbook ledger, and Microscope Fund budget planner.",
  icons: {
    icon: "/favicon.svg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="bn"
      className={`${notoSansBengali.variable} ${inter.variable} ${ibmPlexMono.variable}`}
    >
      <body className="min-h-screen bg-[#f3f4f6] text-[#111827] antialiased">
        <LedgerProvider>{children}</LedgerProvider>
      </body>
    </html>
  );
}
