import type { Metadata } from "next";
import { Be_Vietnam_Pro } from "next/font/google";
import "./globals.css";
import "./optics-ai.css";
import "./hk1-review.css";

const beVietnamPro = Be_Vietnam_Pro({
  weight: ["400", "600", "700", "900"],
  subsets: ["latin", "vietnamese"],
  display: "swap",
  variable: "--font-be-vietnam-pro",
  fallback: ["Segoe UI", "Arial", "sans-serif"],
});

export const metadata: Metadata = {
  title: "Vật lí 9, Công nghệ 8, Công nghệ 6 | Lawrence S. Ting School",
  description: "Phòng thí nghiệm số môn Vật lí 9, Công nghệ 8 và Công nghệ 6 của Ms. Quỳnh tại Lawrence S. Ting School.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="vi" className={beVietnamPro.variable}>
      <body>{children}</body>
    </html>
  );
}
