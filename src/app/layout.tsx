import type { Metadata } from "next";
import { Cormorant_Garamond, Lora, Noto_Serif_Thai } from "next/font/google";
import "./globals.css";

const cormorant = Cormorant_Garamond({ variable: "--font-cormorant", subsets: ["latin"], weight: ["300", "400"] });
const lora = Lora({ variable: "--font-lora", subsets: ["latin"], weight: ["400", "500"] });
const notoSerifThai = Noto_Serif_Thai({
  variable: "--font-noto-serif-thai",
  subsets: ["thai"],
  weight: ["300", "400", "500"],
});

export const metadata: Metadata = {
  title: "ระบบสต็อกร้านอาหาร",
  description: "จัดการสต็อกวัตถุดิบ คลังกลางและสาขา",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="th" className={`${cormorant.variable} ${lora.variable} ${notoSerifThai.variable} h-full`}>
      <body className="min-h-full">{children}</body>
    </html>
  );
}
