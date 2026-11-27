// 레버리지 ETF 본전·탈출 계산식. 비율은 전부 소수다(0.25 = 25%).
// g: ETF 본전 필요 상승률, L: 배수, sigma: 본주 연 변동성, years: 회복까지 걸린다고 가정한 기간(년)

/** ETF 본전 필요 상승률 g = 평단가 / 현재가 − 1. 손실률이 x면 x / (1 − x)와 같다. */
export const breakEvenGain = (avg: number, price: number) => avg / price - 1;

/** 본주 필요 상승률, 단순값: g / L */
export const underlyingSimple = (g: number, L: number) => g / L;

/**
 * 본주 필요 상승률, 현실 추정.
 * 일일 리밸런싱 근사식 ln(ETF) = L·ln(본주) − (L² − L)/2 · σ² · T 를 본주에 대해 푼 것.
 * σ = 0이면 (1 + g)^(1/L) − 1. 운용보수·조달 비용은 빠진 근사다.
 */
export const underlyingRealistic = (g: number, L: number, sigma = 0, years = 0) =>
  Math.exp((Math.log(1 + g) + ((L * L - L) / 2) * sigma ** 2 * years) / L) - 1;

/** 본주의 하루하루 수익률을 매일 L배로 따라간 ETF의 누적 수익률 (경로 의존 확인용) */
export const leveragedPath = (dailyReturns: number[], L: number) =>
  dailyReturns.reduce((value, r) => value * (1 + L * r), 1) - 1;

/** 물타기 뒤 새 평단 = (평단가 × 수량 + 현재가 × 추가 수량) / (수량 + 추가 수량) */
export const averageDown = (avg: number, qty: number, price: number, addQty: number) =>
  (avg * qty + price * addQty) / (qty + addQty);

/** 원화 평가손익 = 수량 × (현재가 × 현재 환율 − 평단가 × 매수 환율) */
export const krwPnl = (qty: number, avg: number, price: number, fxBuy: number, fxNow: number) =>
  qty * (price * fxNow - avg * fxBuy);

/** 원화 본전에 필요한 ETF 달러 가격 상승률 = (평단가 × 매수 환율) / (현재가 × 예상 환율) − 1 */
export const krwBreakEvenGain = (avg: number, price: number, fxBuy: number, fxExpected: number) =>
  (avg * fxBuy) / (price * fxExpected) - 1;
