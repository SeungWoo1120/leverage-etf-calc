// 종목과 가정값은 전부 이 파일에서만 고친다.

export type Leverage = 1 | 2 | 3;
export type Preset = { ticker: string; leverage: Leverage; underlying: string };

// 배수는 펀드 공식 이름(…2X / 3X) 기준. 운용사가 배수를 바꾼 적이 있는 종목(NVDL, TSLL)도 있으니
// 바뀌면 여기만 고치면 된다.
export const PRESETS: Preset[] = [
  { ticker: 'SOXL', leverage: 3, underlying: 'NYSE 반도체 지수' },
  { ticker: 'TQQQ', leverage: 3, underlying: '나스닥100 지수' },
  { ticker: 'NVDL', leverage: 2, underlying: '엔비디아(NVDA)' },
  { ticker: 'MUU', leverage: 2, underlying: '마이크론(MU)' },
  { ticker: 'TSLL', leverage: 2, underlying: '테슬라(TSLA)' },
];

// 변동성 슬라이더 각 단계가 뜻하는 본주 연 변동성(σ). 화면에도 그대로 적는다.
// 가정값: 낮음 ≈ 대형 지수가 잔잔할 때, 보통 ≈ 반도체 지수·대형 기술주, 높음 ≈ 개별주가 크게 흔들릴 때.
export const VOL_LEVELS = [
  { label: '낮음', sigma: 0.2 },
  { label: '보통', sigma: 0.4 },
  { label: '높음', sigma: 0.6 },
];

// 회복까지 걸린다고 가정하는 기간(개월). 끌림은 기간에도 비례하므로 반드시 함께 고른다.
export const PERIODS = [3, 6, 12];
