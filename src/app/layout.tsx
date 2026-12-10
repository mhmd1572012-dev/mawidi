import type { Metadata } from "next";
import { IBM_Plex_Sans_Arabic } from "next/font/google";
import "./globals.css";

const plex = IBM_Plex_Sans_Arabic({
  variable: "--font-plex",
  subsets: ["arabic", "latin"],
  weight: ["400", "500", "600", "700"],
});

export const metadata: Metadata = {
  title: "موعدي – حجز المواعيد لمحلك عبر واتساب",
  description:
    "رابط حجز خاص بمحلك، وتذكير تلقائي على واتساب يقلل غياب الزبائن. للحلاقين والصالونات والعيادات.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ar" dir="rtl" className={`${plex.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col bg-sand text-ink">{children}</body>
    </html>
  );
}
