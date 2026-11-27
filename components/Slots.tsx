// 수익화 자리. 지금은 자리만 잡아 두었고 실제 광고·후원·분석 코드는 하나도 들어 있지 않다.
// 운영(프로덕션) 빌드에서는 채우기 전까지 아무것도 그리지 않는다. 방문자에게 빈 상자가 보이지 않게 하기 위함.

const isDev = process.env.NODE_ENV !== 'production';

function DevOnlyBox({ children }: { children: string }) {
  return (
    <div className="rounded-2xl border border-dashed border-slate-300 p-4 text-center text-xs text-slate-400">
      {children}
    </div>
  );
}

/**
 * Google AdSense 배너 자리.
 * 붙이는 법:
 *  1) app/layout.tsx 의 <head>에 AdSense 스크립트(adsbygoogle.js?client=ca-pub-…)를 넣는다.
 *  2) 아래 return 을 <ins className="adsbygoogle" data-ad-client="ca-pub-…" data-ad-slot="…" /> 로 바꾼다.
 */
export function AdSlot() {
  if (!isDev) return null;
  return <DevOnlyBox>광고 자리 (AdSense) · 개발 화면에서만 보여요</DevOnlyBox>;
}

/**
 * 후원 링크 자리.
 * SUPPORT_URL 에 주소(토스 아이디, Buy Me a Coffee 등)를 넣으면 버튼이 나타난다.
 */
const SUPPORT_URL: string = '';

export function SupportLink() {
  if (!SUPPORT_URL) return isDev ? <DevOnlyBox>후원 링크 자리 · 개발 화면에서만 보여요</DevOnlyBox> : null;
  return (
    <a
      href={SUPPORT_URL}
      target="_blank"
      rel="noopener noreferrer"
      className="block rounded-2xl bg-white p-4 text-center text-sm font-semibold text-slate-700"
    >
      도움이 됐다면 커피 한 잔 ☕
    </a>
  );
}
