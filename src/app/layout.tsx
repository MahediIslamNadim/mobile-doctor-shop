import type { Metadata } from "next";
import { IBM_Plex_Mono, Inter, Noto_Sans_Bengali } from "next/font/google";
import "./globals.css";
import { LedgerProvider } from "@/context/LedgerContext";
import { ThemeProvider } from "@/context/ThemeContext";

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
  title: "Mobile Doctor — রিপেয়ার খাতা, ওয়ারেন্টি ও ক্যাশবুক | কদমচাল বাজার, অষ্টগ্রাম, কিশোরগঞ্জ",
  description:
    "Mobile Doctor (Kodomchal Bazar, Austagram, Kishoreganj) — Single-owner mobile repair shop register, 4-layer anti-dispute warranty verification, cashbook ledger, and Microscope Fund budget planner.",
  icons: {
    icon: "/favicon.svg",
  },
};

const THEME_INIT_SCRIPT = `(function(){try{var k="mobile_doctor_theme";var t=localStorage.getItem(k);var d=t==="dark"||((!t||t==="system")&&window.matchMedia&&window.matchMedia("(prefers-color-scheme: dark)").matches);var r=document.documentElement;if(d){r.classList.add("dark");r.style.colorScheme="dark";}else{r.classList.remove("dark");r.style.colorScheme="light";}}catch(e){}})();`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="bn"
      suppressHydrationWarning
      className={`${notoSansBengali.variable} ${inter.variable} ${ibmPlexMono.variable}`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="min-h-screen bg-[#f3f4f6] text-[#111827] antialiased">
        <ThemeProvider>
          <LedgerProvider>{children}</LedgerProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
