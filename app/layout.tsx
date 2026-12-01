import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import './globals.css';

const title = '레버리지 ETF 본전·탈출 계산기';
const description =
  'SOXL·TQQQ 같은 레버리지 ETF에 물렸을 때, 본주가 몇 % 올라야 본전인지 물타기·환율까지 바로 계산해 보세요.';

// 아이콘과 공유 미리보기 이미지는 app/ 폴더의 파일(icon.svg, apple-icon.png, opengraph-image.png)을
// Next가 알아서 <head>에 넣는다. 미리보기 이미지는 절대 주소여야 해서 사이트 주소(metadataBase)가 필요하다.
// GitHub Pages는 워크플로가 NEXT_PUBLIC_SITE_URL을 넘기고, Vercel은 비워 두면 Next가 배포 주소를 쓴다.
const siteUrl = process.env.NEXT_PUBLIC_SITE_URL;

export const metadata: Metadata = {
  metadataBase: siteUrl ? new URL(siteUrl) : undefined,
  title,
  description,
  openGraph: { title, description, type: 'website', locale: 'ko_KR', siteName: title },
  twitter: { card: 'summary_large_image', title, description },
};

export const viewport: Viewport = { themeColor: '#f2f4f6' };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ko">
      <head>
        {/* 한글 웹폰트 Pretendard. 화면에 쓰인 글자만 내려받는 동적 서브셋이라 가볍다. */}
        <link
          rel="stylesheet"
          crossOrigin="anonymous"
          href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css"
        />
      </head>
      <body>{children}</body>
    </html>
  );
}
