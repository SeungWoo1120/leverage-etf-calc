// 실행: npm test  (Node 24가 TypeScript를 바로 읽으므로 테스트 프레임워크 없음)
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  averageDown,
  breakEvenGain,
  krwBreakEvenGain,
  krwPnl,
  leveragedPath,
  underlyingRealistic,
  underlyingSimple,
} from './calc.ts';

// 소수 넷째 자리(= 0.01%p)까지 같은지 본다
const near = (actual: number, expected: number, eps = 5e-5) =>
  assert.ok(Math.abs(actual - expected) < eps, `${actual} ≠ ${expected}`);

test('ETF 본전 필요 상승률: 손실률 x → x / (1 − x)', () => {
  near(breakEvenGain(100, 50), 1); // −50% → +100%
  near(breakEvenGain(100, 80), 0.25); // −20% → +25%
  for (const x of [0.1, 0.35, 0.7]) near(breakEvenGain(100, 100 * (1 - x)), x / (1 - x));
});

test('본주 필요 상승률 (g = 1, ETF가 +100% 올라야 본전)', () => {
  // L = 3
  near(underlyingRealistic(1, 3), 0.2599); // σ = 0
  near(underlyingSimple(1, 3), 0.3333);
  near(underlyingRealistic(1, 3, 0.4, 1), 0.4785);
  // L = 2
  near(underlyingRealistic(1, 2), 0.4142); // σ = 0
  near(underlyingSimple(1, 2), 0.5);
  near(underlyingRealistic(1, 2, 0.4, 1), 0.532);
});

test('σ = 0이면 (1 + g)^(1/L) − 1, 1배는 끌림이 없다', () => {
  near(underlyingRealistic(0.5, 3), 1.5 ** (1 / 3) - 1);
  near(underlyingRealistic(0.5, 1, 0.6, 1), 0.5);
});

test('끌림은 변동성과 기간 둘 다에 비례해 커진다', () => {
  const base = underlyingRealistic(1, 3, 0.4, 0.5);
  assert.ok(underlyingRealistic(1, 3, 0.6, 0.5) > base);
  assert.ok(underlyingRealistic(1, 3, 0.4, 1) > base);
});

test('경로 의존: 본주가 −10% 뒤 +11.11%로 원금을 회복해도 ETF는 못 돌아온다', () => {
  const path = [-0.1, 1 / 0.9 - 1];
  near(leveragedPath(path, 1), 0);
  near(leveragedPath(path, 2), -0.0222);
  near(leveragedPath(path, 3), -0.0667);
});

test('환율: 원화 평가손익과 원화 본전 필요 상승률', () => {
  // 10주, 평단 $20(환율 1,300) → 현재 $15(환율 1,400)
  assert.equal(krwPnl(10, 20, 15, 1300, 1400), 10 * (15 * 1400 - 20 * 1300)); // −50,000원
  near(krwBreakEvenGain(20, 15, 1300, 1400), 26000 / 21000 - 1); // +23.81%
  // 환율이 그대로면 달러 기준 본전 상승률과 같다
  near(krwBreakEvenGain(20, 15, 1300, 1300), breakEvenGain(20, 15));
});

test('물타기: 새 평단', () => {
  assert.equal(averageDown(100, 10, 50, 10), 75);
  assert.equal(averageDown(100, 10, 50, 0), 100);
  // 평단 100·현재가 50에서 같은 수량을 더 사면 필요 반등률 +100% → +50%
  near(breakEvenGain(averageDown(100, 10, 50, 10), 50), 0.5);
});

test('화면 방식: 수익률과 "원금의 m배 추가"만으로 계산해도 가격으로 계산한 것과 같다', () => {
  // 화면은 평단가 1, 현재가 1 − 손실률로 둔다. 원금의 m배를 현재가에 사면 추가 수량은 m / 현재가.
  // 손실률 x, 추가 비율 m → 새 필요 반등률은 x / (1 − x + m)
  for (const [x, m] of [[0.5, 1], [0.5, 0.5], [0.3, 2], [0.8, 0.25]]) {
    const P = 1 - x;
    near(breakEvenGain(averageDown(1, 1, P, m / P), P), x / (1 - x + m));
  }
  // 가격 예시와 대조: 평단 $30·100주($3,000) 현재 $15, $3,000 추가 → 평단 $20, 필요 반등 +33.33%
  near(breakEvenGain(averageDown(30, 100, 15, 3000 / 15), 15), breakEvenGain(averageDown(1, 1, 0.5, 1 / 0.5), 0.5));
  // 환율: 비율만 있어도 같은 값 (매수 1,300 → 지금 1,400 은 +7.69%)
  near(krwBreakEvenGain(20, 15, 1300, 1400), krwBreakEvenGain(1, 0.75, 1, 1400 / 1300));
});
