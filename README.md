# 레버리지 ETF 본전·탈출 계산기

물린 레버리지 ETF(SOXL, TQQQ 등)가 본전이 되려면 ETF와 본주가 몇 % 올라야 하는지, 물타기·환율·변동성 끌림까지 바로 계산하는 모바일 웹앱입니다.
서버 없이 브라우저에서만 계산합니다. 참고용 시뮬레이션이며 매수·매도 권유가 아닙니다.

## 실행

```
npm install
npm run dev     # 개발 서버
npm test        # 계산식 점검 (Node 22.18 이상)
npm run build   # out/ 폴더로 정적 내보내기
```

## 고칠 곳

- 종목·배수·변동성 가정값: `lib/presets.ts`
- 계산식과 테스트: `lib/calc.ts`, `lib/calc.test.ts`
- 광고·후원 자리: `components/Slots.tsx` (지금은 비어 있음)
- 파비콘·공유 미리보기: `app/icon.svg`, `app/apple-icon.png`, `app/opengraph-image.png` (미리보기 원본과 다시 찍는 법은 `scripts/og-image.html`)

## 배포

- GitHub Pages: `main`에 푸시하면 `.github/workflows/pages.yml`이 테스트 → 빌드 → 배포합니다. 경로(`/레포이름`)는 워크플로가 `NEXT_PUBLIC_BASE_PATH`로 넘깁니다.
- Vercel: 환경변수 없이 그대로 올리면 됩니다.

## 계산 가정

- ETF 본전 필요 상승률 g = 평단가 / 현재가 − 1
- 본주 필요 상승률(추정) = exp((ln(1 + g) + (L² − L)/2 · σ² · T) / L) − 1
  (L 배수, σ 본주 연 변동성, T 회복 기간(년). 일일 리밸런싱 근사이고 운용보수·조달 비용은 빠져 있음)
