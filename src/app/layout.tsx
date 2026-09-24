import type { Metadata } from "next";
import { IBM_Plex_Sans_Thai, Noto_Serif_Thai } from "next/font/google";
import "./globals.css";

const plexThai = IBM_Plex_Sans_Thai({
  variable: "--font-plex-thai",
  subsets: ["thai", "latin"],
  weight: ["300", "400", "500", "600", "700"],
});
// Serif accent for the sign-in headline only.
const notoSerifThai = Noto_Serif_Thai({
  variable: "--font-noto-serif-thai",
  subsets: ["thai"],
  weight: ["300", "400"],
});

export const metadata: Metadata = {
  title: "ระบบสต็อกร้านอาหาร",
  description: "จัดการสต็อกวัตถุดิบ คลังกลางและสาขา",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="th" className={`${plexThai.variable} ${notoSerifThai.variable} h-full`}>
      <body className="min-h-full">{children}</body>
    </html>
  );
}
