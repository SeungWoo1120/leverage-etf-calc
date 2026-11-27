import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import './globals.css';

export const metadata: Metadata = {
  title: '레버리지 ETF 본전·탈출 계산기',
  description:
    'SOXL·TQQQ 같은 레버리지 ETF에 물렸을 때, 본주가 몇 % 올라야 본전인지 물타기·환율까지 바로 계산해 보세요.',
};

export const viewport: Viewport = { themeColor: '#f2f4f6' };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ko">
      <body>{children}</body>
    </html>
  );
}
