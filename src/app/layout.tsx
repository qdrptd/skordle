import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Skordle",
  description: "사전 API로 검증하는 한글 단어 보드 게임",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ko" suppressHydrationWarning>
      <body suppressHydrationWarning>{children}</body>
    </html>
  );
}
