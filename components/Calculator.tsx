'use client';

import { useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { toPng } from 'html-to-image';
import {
  averageDown,
  breakEvenGain,
  krwBreakEvenGain,
  krwPnl,
  leveragedPath,
  underlyingRealistic,
  underlyingSimple,
} from '@/lib/calc';
import { PERIODS, PRESETS, VOL_LEVELS, type Leverage } from '@/lib/presets';
import { AdSlot, SupportLink } from './Slots';

// 입력은 증권앱에 떠 있는 '수익률' 하나. 본전 계산은 평단가·현재가 대신 비율만 있으면 된다.
// 평단가를 1, 현재가를 (1 − 손실률)로 두고 lib/calc 의 함수를 그대로 쓴다.

const CUSTOM = '직접';

// ── 표기 ──────────────────────────────────────────────────
const num = (s: string) => Number(s.replace(/[^\d.]/g, '')) || 0;
const pct = (x: number, d = 1) => `${x > 0 ? '+' : ''}${(x * 100).toFixed(d)}%`;
const won = (x: number) =>
  x >= 1e8 ? `${(x / 1e8).toFixed(1)}억원` : x >= 1e4 ? `${Math.round(x / 1e4).toLocaleString('ko-KR')}만원` : `${Math.round(x)}원`;
const signedWon = (x: number) => `${x > 0 ? '+' : x < 0 ? '-' : ''}${won(Math.abs(x))}`;
const fillStyle = (value: number, min: number, max: number, fill = '#3182f6') =>
  ({ '--p': `${((value - min) / (max - min)) * 100}%`, '--fill': fill }) as CSSProperties;

// ── 부품 ──────────────────────────────────────────────────
function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={`min-h-11 shrink-0 rounded-full px-4 text-[15px] font-bold transition active:scale-95 ${
        on ? 'bg-[#191f28] text-white' : 'bg-white text-[#4e5968]'
      }`}
    >
      {children}
    </button>
  );
}

function Seg<T extends string | number>(props: { label: string; value: T; options: { value: T; label: ReactNode }[]; onChange: (v: T) => void }) {
  return (
    <div role="group" aria-label={props.label} className="flex rounded-2xl bg-[#f2f4f6] p-1">
      {props.options.map((o) => (
        <button
          key={String(o.value)}
          type="button"
          aria-pressed={props.value === o.value}
          onClick={() => props.onChange(o.value)}
          className={`min-h-10 flex-1 rounded-xl text-[15px] font-semibold transition ${
            props.value === o.value ? 'bg-white text-[#191f28] shadow-sm' : 'text-[#8b95a1]'
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

function Row({ label, value, className = '' }: { label: string; value: string; className?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-1">
      <span className="text-[15px] text-[#6b7684]">{label}</span>
      <span className={`text-[15px] font-bold whitespace-nowrap tabular-nums ${className}`}>{value}</span>
    </div>
  );
}

// ── 화면 ──────────────────────────────────────────────────
export default function Calculator() {
  const [ticker, setTicker] = useState(PRESETS[0].ticker);
  const [customL, setCustomL] = useState<Leverage>(2);
  const [lossStr, setLossStr] = useState('50'); // 손실률(%) — 부호 없이
  const [addPct, setAddPct] = useState(0); // 원금 대비 추가 투입(%)
  const [principal, setPrincipal] = useState(''); // 원금(만원), 선택
  const [vol, setVol] = useState(1);
  const [months, setMonths] = useState(6);
  const [fxPct, setFxPct] = useState(0); // 산 뒤로 환율 변화(%)
  const [notice, setNotice] = useState(['', '']);
  const cardRef = useRef<HTMLDivElement>(null);
  const assumeRef = useRef<HTMLElement>(null);

  // 종목
  const preset = PRESETS.find((p) => p.ticker === ticker);
  const L = preset?.leverage ?? customL;
  const name = preset?.ticker ?? `${L}배 ETF`;
  const underlying = preset?.underlying ?? '본주';

  // 본전
  const x = Math.min(num(lossStr), 99) / 100; // 손실률
  const P = 1 - x; // 평단가 1 기준 현재가
  const under = x > 0;
  const g = under ? breakEvenGain(1, P) : 0; // ETF 본전 필요 상승률
  const { label: volLabel, sigma } = VOL_LEVELS[vol];
  const years = months / 12;
  const smooth = (gain: number) => underlyingRealistic(gain, L); // 흔들림 없이 오를 때
  const real = (gain: number) => underlyingRealistic(gain, L, sigma, years); // 고른 변동성·기간
  const rangeText = (gain: number) => (L === 1 ? pct(gain) : `${pct(smooth(gain))} ~ ${pct(real(gain))}`);

  // 물타기: 원금의 m배를 현재가에 더 산다
  const m = addPct / 100;
  const newAvg = averageDown(1, 1, P, m / P);
  const newG = breakEvenGain(newAvg, P);
  const newLoss = P / newAvg - 1;
  const I = num(principal) * 1e4; // 원금(원)

  // 환율: 산 뒤로 c만큼 오른 환율이 그대로 머문다고 본다
  const c = fxPct / 100;
  const krwRet = P * (1 + c) - 1;
  const wonG = krwBreakEvenGain(1, P, 1, 1 + c);

  // 공유
  const line = under
    ? `${name}(${L}배) ${pct(-x)} 물림 · 탈출까지 ETF ${pct(g)}, ${underlying} ${rangeText(g)} 필요(추정)` +
      (m > 0 ? ` · ${I > 0 ? `${won(I * m)}` : `원금 ${addPct}%`} 물타면 ETF ${pct(newG)}로 줄어듦` : '')
    : `${name}(${L}배) 이미 본전 위`;
  const say = (text: string) => setNotice([text, line]);
  const toast = notice[1] === line ? notice[0] : '';

  const savePng = async () => {
    if (!cardRef.current) return;
    try {
      const url = await toPng(cardRef.current, { pixelRatio: 2 });
      const a = document.createElement('a');
      a.href = url;
      a.download = `${name}-탈출조건.png`;
      a.click();
      say('카드 이미지를 저장했어요');
    } catch {
      say('이미지 저장이 막혀 있어요. 화면을 캡처해 주세요');
    }
  };

  const copyLine = async () => {
    try {
      await navigator.clipboard.writeText(line);
    } catch {
      // 카카오톡 같은 인앱 브라우저는 클립보드 API를 막는다 → 예전 방식으로 한 번 더 시도
      const ta = document.createElement('textarea');
      ta.value = line;
      document.body.append(ta);
      ta.select();
      const done = document.execCommand('copy');
      ta.remove();
      if (!done) return say('복사가 막혀 있어요. 공유 카드 아래 문장을 길게 눌러 복사해 주세요');
    }
    say('한 줄 요약을 복사했어요');
  };

  return (
    <main className="mx-auto max-w-md px-4 pt-6 pb-40 break-keep">
      <header className="flex items-center gap-2 px-1">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={`${process.env.NEXT_PUBLIC_BASE_PATH ?? ''}/icon.svg`} alt="" className="h-7 w-7" />
        <span className="text-[17px] font-bold tracking-tight">탈출 계산기</span>
        <span className="ml-auto text-[13px] text-[#8b95a1]">레버리지 ETF</span>
      </header>

      {/* 종목 */}
      <div className="-mx-4 mt-5 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">
        {PRESETS.map((p) => (
          <Chip key={p.ticker} on={ticker === p.ticker} onClick={() => setTicker(p.ticker)}>
            {p.ticker}
            <span className="ml-1 text-[13px] font-medium opacity-50">{p.leverage}x</span>
          </Chip>
        ))}
        <Chip on={!preset} onClick={() => setTicker(CUSTOM)}>
          {CUSTOM}
        </Chip>
      </div>
      {!preset && (
        <div className="mt-2">
          <Seg label="배수" value={customL} onChange={setCustomL} options={([1, 2, 3] as const).map((n) => ({ value: n, label: `${n}배` }))} />
        </div>
      )}

      {/* 입력: 수익률 하나 */}
      <section className="mt-3 rounded-[28px] bg-white p-5">
        <div className="flex items-baseline justify-between">
          <h1 className="text-[17px] font-bold">지금 몇 % 물렸어요?</h1>
          <span className="text-[13px] text-[#8b95a1]">증권앱 수익률 그대로</span>
        </div>
        <label className="mt-2 flex items-baseline text-[52px] leading-none font-extrabold tracking-tight text-[#3182f6] tabular-nums">
          <span>-</span>
          <input
            type="text"
            inputMode="decimal"
            aria-label="손실률 (%)"
            value={lossStr}
            onChange={(e) => setLossStr(e.target.value.replace(/[^\d.]/g, '').slice(0, 5))}
            onFocus={(e) => e.target.select()}
            style={{ width: `${Math.max(1, lossStr.length) * 0.62}em` }}
            className="min-w-[0.7em] bg-transparent outline-none"
          />
          <span className="text-[36px]">%</span>
        </label>
        <input
          type="range"
          aria-label="손실률 슬라이더"
          min={0}
          max={90}
          step={1}
          value={Math.min(90, x * 100)}
          onChange={(e) => setLossStr(e.target.value)}
          style={fillStyle(Math.min(90, x * 100), 0, 90)}
          className="slider mt-3"
        />
        <div className="flex justify-between text-[12px] text-[#b0b8c1]">
          <span>0%</span>
          <span>-45%</span>
          <span>-90%</span>
        </div>
      </section>

      {/* 결과 */}
      <section className="mt-3 overflow-hidden rounded-[28px] bg-gradient-to-br from-[#3182f6] via-[#4a6cf7] to-[#7457f5] p-6 text-white shadow-[0_18px_40px_-14px_rgba(49,130,246,0.6)]">
        {under ? (
          <>
            <p className="text-[15px] text-white/80">
              {name} 탈출하려면 {underlying}가
            </p>
            <p className="mt-2 text-[60px] leading-none font-extrabold tracking-tight tabular-nums">{pct(L === 1 ? g : real(g))}</p>
            <p className="mt-2 text-[17px] font-semibold">올라야 해요</p>

            <div className="mt-6 grid grid-cols-3 gap-2 text-center">
              {[
                ['ETF 기준', pct(g)],
                [L > 1 ? '쭉 오르면' : '본주', pct(smooth(g))],
                [L > 1 ? `단순 ÷${L}` : '단순', pct(underlyingSimple(g, L))],
              ].map(([k, v]) => (
                <div key={k} className="rounded-2xl bg-white/15 px-1 py-3">
                  <p className="text-[12px] text-white/75">{k}</p>
                  <p className="mt-0.5 text-[16px] font-bold tabular-nums">{v}</p>
                </div>
              ))}
            </div>

            <button
              type="button"
              onClick={() => assumeRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
              className="mt-4 text-left text-[13px] leading-relaxed text-white/80"
            >
              {L > 1
                ? `변동성 ${volLabel}(연 ${sigma * 100}%) · 회복 ${months}개월로 잡은 추정이에요 `
                : '1배라 끌림 없이 ETF와 같은 폭이에요 '}
              <span className="font-semibold text-white underline underline-offset-2">가정 바꾸기</span>
            </button>
          </>
        ) : (
          <p className="py-6 text-[26px] font-extrabold">이미 본전 위예요 🎉</p>
        )}
      </section>

      {/* 물타기 */}
      {under && (
        <section className="mt-3 rounded-[28px] bg-white p-5">
          <h2 className="text-[17px] font-bold">물 좀 타면 얼마나 줄어들까?</h2>
          <p className="mt-1 text-[14px] text-[#8b95a1]">지금 가격에 원금의 몇 %를 더 넣을지 골라 보세요</p>

          <div className="mt-4 flex gap-2">
            {[50, 100, 200].map((v) => (
              <button
                key={v}
                type="button"
                aria-pressed={addPct === v}
                onClick={() => setAddPct(addPct === v ? 0 : v)}
                className={`min-h-11 flex-1 rounded-2xl text-[15px] font-bold transition active:scale-95 ${
                  addPct === v ? 'bg-[#e8f3ff] text-[#3182f6]' : 'bg-[#f2f4f6] text-[#4e5968]'
                }`}
              >
                {v === 100 ? '원금만큼' : `원금 ${v}%`}
              </button>
            ))}
          </div>
          <input
            type="range"
            aria-label="추가 투입 비율"
            min={0}
            max={300}
            step={10}
            value={addPct}
            onChange={(e) => setAddPct(Number(e.target.value))}
            style={fillStyle(addPct, 0, 300)}
            className="slider mt-2"
          />
          <div className="flex justify-between text-[12px] text-[#b0b8c1]">
            <span>안 타기</span>
            <span className="font-semibold text-[#3182f6]">
              {addPct > 0 ? `원금의 ${addPct}%${I > 0 ? ` · ${won(I * m)}` : ''}` : ''}
            </span>
            <span>3배</span>
          </div>

          <div className="mt-4 rounded-3xl bg-[#f7f8fa] p-4">
            <p className="text-[13px] text-[#8b95a1]">본전까지 ETF가 올라야 하는 폭</p>
            <p className="mt-1 text-[32px] leading-tight font-extrabold tabular-nums">
              {m > 0 ? (
                <>
                  <span className="text-[#b0b8c1] line-through decoration-2">{pct(g, 0)}</span>
                  <span className="mx-2 text-[#b0b8c1]">→</span>
                  <span className="text-[#3182f6]">{pct(newG)}</span>
                </>
              ) : (
                pct(g)
              )}
            </p>
            <div className="mt-3 h-3 overflow-hidden rounded-full bg-[#e5e8eb]">
              <div
                className="h-full rounded-full bg-[#3182f6] transition-[width] duration-300"
                style={{ width: `${(newG / g) * 100}%` }}
              />
            </div>
            {m > 0 && (
              <div className="mt-3">
                <Row label="손실률" value={`${pct(-x)} → ${pct(newLoss)}`} className="text-[#3182f6]" />
                <Row label={`${underlying.length > 8 ? '본주' : underlying} 필요 상승`} value={rangeText(newG)} />
              </div>
            )}
          </div>

          <label className="mt-3 flex items-center gap-3 rounded-2xl border border-[#e5e8eb] px-4 py-3">
            <span className="shrink-0 text-[14px] text-[#6b7684]">원금 (선택)</span>
            <input
              type="text"
              inputMode="numeric"
              aria-label="원금 (만원)"
              value={principal}
              onChange={(e) => setPrincipal(e.target.value.replace(/[^\d]/g, '').slice(0, 7))}
              placeholder="넣으면 금액으로 보여줘요"
              className="min-w-0 flex-1 bg-transparent text-right text-[16px] font-bold tabular-nums outline-none placeholder:text-[14px] placeholder:font-normal placeholder:text-[#b0b8c1]"
            />
            <span className="shrink-0 text-[14px] text-[#6b7684]">만원</span>
          </label>
          {I > 0 && (
            <p className="mt-2 px-1 text-[13px] text-[#6b7684]">
              지금 평가손익 <b className="text-[#3182f6]">{signedWon(-x * I)}</b>
              {m > 0 && (
                <>
                  {' '}
                  · 더 넣을 돈 <b className="text-[#191f28]">{won(I * m)}</b>
                </>
              )}
            </p>
          )}
        </section>
      )}

      {/* 가정 */}
      <section ref={assumeRef} className="mt-3 scroll-mt-4 space-y-5 rounded-[28px] bg-white p-5">
        <h2 className="text-[17px] font-bold">가정 바꾸기</h2>
        <div className="space-y-2">
          <p className="text-[14px] text-[#6b7684]">본주가 얼마나 출렁일까요? (연 변동성)</p>
          <Seg
            label="본주 변동성"
            value={vol}
            onChange={setVol}
            options={VOL_LEVELS.map((v, i) => ({
              value: i,
              label: (
                <>
                  {v.label}
                  <span className="ml-1 text-[12px] font-medium opacity-60">{v.sigma * 100}%</span>
                </>
              ),
            }))}
          />
        </div>
        <div className="space-y-2">
          <p className="text-[14px] text-[#6b7684]">본전까지 얼마나 걸릴 것 같나요?</p>
          <Seg label="회복 기간" value={months} onChange={setMonths} options={PERIODS.map((v) => ({ value: v, label: `${v}개월` }))} />
        </div>
        {L > 1 && (
          <p className="rounded-2xl bg-[#f7f8fa] p-3 text-[13px] leading-relaxed text-[#6b7684]">
            출렁일수록, 오래 걸릴수록 더 올라야 해요. 본주가 -10% 뒤 +11.1%로 제자리에 와도 {L}배 ETF는{' '}
            <b className="text-[#3182f6]">{pct(leveragedPath([-0.1, 1 / 0.9 - 1], L), 2)}</b>예요. 일일 리밸런싱 근사식이고
            운용보수·조달 비용은 빠져 있어요.
          </p>
        )}

        <div className="space-y-2 border-t border-[#f2f4f6] pt-5">
          <div className="flex items-baseline justify-between">
            <p className="text-[14px] text-[#6b7684]">산 뒤로 환율이 얼마나 변했나요?</p>
            <span className="text-[15px] font-bold tabular-nums">{fxPct > 0 ? `+${fxPct}` : fxPct}%</span>
          </div>
          <input
            type="range"
            aria-label="환율 변화"
            min={-15}
            max={15}
            step={1}
            value={fxPct}
            onChange={(e) => setFxPct(Number(e.target.value))}
            style={fillStyle(fxPct, -15, 15, '#8b95a1')}
            className="slider"
          />
          <div className="flex justify-between text-[12px] text-[#b0b8c1]">
            <span>원화 강세 -15%</span>
            <span>그대로</span>
            <span>+15% 원화 약세</span>
          </div>
          {fxPct !== 0 && under && (
            <div className="rounded-2xl bg-[#f7f8fa] px-4 py-3">
              <Row label="원화 수익률" value={pct(krwRet)} className={krwRet < 0 ? 'text-[#3182f6]' : 'text-[#f04452]'} />
              {I > 0 && <Row label="원화 평가손익" value={signedWon(krwPnl(I, 1, P, 1, 1 + c))} />}
              {wonG > 0 ? (
                <>
                  <Row label="원화 본전까지 ETF" value={pct(wonG)} />
                  <Row label="본주 필요 상승" value={rangeText(wonG)} />
                  <p className="pt-1 text-[12px] text-[#8b95a1]">환율이 지금 수준에 머문다고 봤어요.</p>
                </>
              ) : (
                <p className="pt-1 text-[14px] text-[#6b7684]">원화로는 이미 본전 위예요.</p>
              )}
            </div>
          )}
        </div>
      </section>

      {/* 공유 카드 (이 div 가 그대로 PNG 가 된다) */}
      <section className="mt-8 space-y-3">
        <h2 className="px-1 text-[17px] font-bold">공유 카드 미리보기</h2>
        <div ref={cardRef} className="rounded-[28px] bg-gradient-to-br from-[#3182f6] via-[#4a6cf7] to-[#7457f5] p-5 text-white">
          <div className="flex items-center justify-between">
            <span className="text-[20px] font-extrabold">
              {name}
              <span className="ml-1.5 text-[14px] font-semibold text-white/70">{L}배</span>
            </span>
            <span className="rounded-full bg-white/15 px-3 py-1 text-[12px] font-semibold">내 탈출 조건</span>
          </div>
          {under ? (
            <>
              <p className="mt-5 text-[14px] text-white/75">
                지금 {pct(-x)} 물림 · 탈출하려면 {underlying}가
              </p>
              <p className="mt-1 text-[44px] leading-none font-extrabold tabular-nums">{pct(L === 1 ? g : real(g))}</p>
              <div className="mt-4 space-y-1 rounded-2xl bg-white/15 px-4 py-3 text-[14px]">
                <div className="flex justify-between">
                  <span className="text-white/75">ETF 기준</span>
                  <b className="tabular-nums">{pct(g)}</b>
                </div>
                <div className="flex justify-between">
                  <span className="text-white/75">본주 범위</span>
                  <b className="tabular-nums">{rangeText(g)}</b>
                </div>
                {m > 0 && (
                  <div className="flex justify-between">
                    <span className="text-white/75">{I > 0 ? won(I * m) : `원금 ${addPct}%`} 물타면</span>
                    <b className="tabular-nums">ETF {pct(newG)}</b>
                  </div>
                )}
              </div>
            </>
          ) : (
            <p className="mt-5 text-[24px] font-extrabold">이미 본전 위예요</p>
          )}
          <p className="mt-4 text-[11px] text-white/60">
            {under && L > 1 && `변동성 ${sigma * 100}% · ${months}개월 가정 추정. `}참고용 시뮬레이션이며 투자 권유가 아닙니다.
          </p>
        </div>
        <p className="rounded-2xl bg-white p-4 text-[14px] leading-relaxed text-[#4e5968] select-all">{line}</p>
      </section>

      {/* 수익화 자리: 지금은 비어 있다. components/Slots.tsx 참고 */}
      <div className="mt-6 space-y-3">
        <AdSlot />
        <SupportLink />
      </div>

      <footer className="mt-6 px-1 text-[12px] leading-relaxed text-[#8b95a1]">
        이 계산기는 참고용 시뮬레이션이며 매수·매도 권유가 아닙니다. 실제 결과는 운용보수, 환율, 시장 상황에 따라 달라질 수
        있어요.
      </footer>

      {/* 한 손 조작용 하단 고정 버튼 */}
      <div className="fixed inset-x-0 bottom-0 z-10 bg-gradient-to-t from-[#f4f5f7] via-[#f4f5f7]/95 to-transparent px-4 pt-8 pb-[max(16px,env(safe-area-inset-bottom))]">
        <div className="mx-auto max-w-md">
          <p role="status" className="mb-2 text-center text-[14px] font-semibold text-[#3182f6] empty:hidden">
            {toast}
          </p>
          <div className="grid grid-cols-[1fr_auto] gap-2">
            <button
              type="button"
              onClick={savePng}
              className="min-h-14 rounded-2xl bg-[#191f28] text-[17px] font-bold text-white transition active:scale-[0.98]"
            >
              내 탈출 카드 저장
            </button>
            <button
              type="button"
              onClick={copyLine}
              className="min-h-14 rounded-2xl bg-white px-5 text-[17px] font-bold text-[#191f28] shadow-sm transition active:scale-[0.98]"
            >
              복사
            </button>
          </div>
        </div>
      </div>
    </main>
  );
}
