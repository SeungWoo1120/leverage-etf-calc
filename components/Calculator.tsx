'use client';

import { useRef, useState, type ReactNode } from 'react';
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

type Cur = 'USD' | 'KRW';
const CUSTOM = '직접 입력';
// 처음 열었을 때 빈 화면 대신 보여 줄 예시 숫자. 하나라도 고치면 '예시' 표시가 사라진다.
const EXAMPLE = { avg: '30', price: '15', qty: '100' };

// ── 숫자 표기 ──────────────────────────────────────────────
const num = (s: string) => Number(s.replace(/,/g, '')) || 0;
const pct = (x: number, d = 2) => `${x > 0 ? '+' : ''}${(x * 100).toFixed(d)}%`;
const money = (x: number, c: Cur) =>
  c === 'USD'
    ? `$${x.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
    : `${Math.round(x).toLocaleString('en-US')}원`;
const short = (x: number, c: Cur) =>
  c === 'USD' ? `$${Math.round(x).toLocaleString('en-US')}` : `${Math.round(x / 10000).toLocaleString('en-US')}만원`;
const signedMoney = (x: number, c: Cur) => `${x > 0 ? '+' : x < 0 ? '-' : ''}${money(Math.abs(x), c)}`;
// 한국 증권앱 관례: 오르면 빨강, 내리면 파랑
const tone = (x: number) => (x > 0 ? 'text-[#f04452]' : x < 0 ? 'text-[#3182f6]' : 'text-[#191f28]');

// ── 작은 부품 ──────────────────────────────────────────────
function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <section className={`rounded-[28px] bg-white p-5 ${className}`}>{children}</section>;
}

function Seg<T extends string | number>(props: {
  value: T;
  options: { value: T; label: ReactNode }[];
  onChange: (v: T) => void;
  label: string;
}) {
  return (
    <div role="group" aria-label={props.label} className="flex rounded-2xl bg-[#f2f4f6] p-1">
      {props.options.map((o) => (
        <button
          key={String(o.value)}
          type="button"
          aria-pressed={props.value === o.value}
          onClick={() => props.onChange(o.value)}
          className={`min-h-10 flex-1 rounded-xl px-2 text-[15px] font-semibold transition ${
            props.value === o.value ? 'bg-white text-[#191f28] shadow-sm' : 'text-[#8b95a1]'
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

function NumField(props: { label: string; unit: string; value: string; onChange: (v: string) => void; placeholder?: string }) {
  return (
    <label className="block rounded-2xl bg-[#f2f4f6] px-4 pt-3 pb-2 focus-within:ring-2 focus-within:ring-[#3182f6]">
      <span className="block text-[13px] text-[#8b95a1]">{props.label}</span>
      <span className="flex items-baseline">
        <input
          type="text"
          inputMode="decimal"
          autoComplete="off"
          aria-label={props.label}
          value={props.value}
          onChange={(e) => props.onChange(e.target.value)}
          onFocus={(e) => e.target.select()}
          placeholder={props.placeholder}
          className="w-full min-w-0 bg-transparent py-1 text-[22px] font-bold tabular-nums outline-none placeholder:font-medium placeholder:text-[#b0b8c1]"
        />
        <span className="ml-1 shrink-0 text-[15px] text-[#8b95a1]">{props.unit}</span>
      </span>
    </label>
  );
}

function Row({ label, value, className = '' }: { label: string; value: string; className?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-1">
      <span className="text-[15px] text-[#6b7684]">{label}</span>
      <span className={`text-right text-[15px] font-bold whitespace-nowrap tabular-nums ${className}`}>{value}</span>
    </div>
  );
}

function Bar({ label, text, ratio, color }: { label: string; text: string; ratio: number; color: string }) {
  return (
    <div className="flex items-center gap-3 text-sm">
      <span className="w-14 shrink-0 text-[#8b95a1]">{label}</span>
      <span className="h-2.5 flex-1 overflow-hidden rounded-full bg-[#f2f4f6]">
        <span
          className={`block h-full rounded-full transition-[width] duration-300 ${color}`}
          style={{ width: `${Math.max(0, Math.min(1, ratio)) * 100}%` }}
        />
      </span>
      <span className="w-20 shrink-0 text-right font-bold tabular-nums">{text}</span>
    </div>
  );
}

// ── 화면 ───────────────────────────────────────────────────
export default function Calculator() {
  const [ticker, setTicker] = useState(PRESETS[0].ticker);
  const [customName, setCustomName] = useState('');
  const [customL, setCustomL] = useState<Leverage>(2);
  const [cur, setCur] = useState<Cur>('USD');
  const [avg, setAvg] = useState(EXAMPLE.avg);
  const [price, setPrice] = useState(EXAMPLE.price);
  const [qty, setQty] = useState(EXAMPLE.qty);
  const [isExample, setIsExample] = useState(true);
  const [fxBuy, setFxBuy] = useState('');
  const [fxNow, setFxNow] = useState('');
  const [vol, setVol] = useState(1);
  const [months, setMonths] = useState(6);
  const [add, setAdd] = useState('');
  const [notice, setNotice] = useState(['', '']); // [안내 문구, 그때의 한 줄 요약]
  const cardRef = useRef<HTMLDivElement>(null);
  const optionsRef = useRef<HTMLElement>(null);

  const edit = (set: (v: string) => void) => (v: string) => {
    set(v);
    setIsExample(false);
  };

  // 종목
  const preset = PRESETS.find((p) => p.ticker === ticker);
  const L = preset?.leverage ?? customL;
  const name = preset?.ticker ?? (customName.trim().toUpperCase() || '내 종목');
  const underlying = preset?.underlying ?? '본주';

  // 기본 계산
  const A = num(avg);
  const P = num(price);
  const Q = num(qty);
  const ok = A > 0 && P > 0;
  const ret = ok ? P / A - 1 : 0; // 현재 수익률
  const g = ok ? breakEvenGain(A, P) : 0; // ETF 본전 필요 상승률
  const under = g > 0; // 물려 있는 상태

  // 본주 필요 상승률: [흔들림 없이 오를 때, 고른 변동성·기간일 때]
  const { label: volLabel, sigma } = VOL_LEVELS[vol];
  const years = months / 12;
  const range = (gain: number) => [underlyingRealistic(gain, L), underlyingRealistic(gain, L, sigma, years)];
  const rangeText = (gain: number, d = 2) => {
    const [lo, hi] = range(gain);
    return L === 1 ? pct(lo, d) : `${pct(lo, d)} ~ ${pct(hi, d)}`;
  };
  const assumption = `연 변동성 ${sigma * 100}%(${volLabel}) · 회복 ${months}개월 가정`;

  // 환율 (달러로 입력했을 때만 의미가 있다)
  const FB = num(fxBuy);
  const FN = num(fxNow);
  const fxOn = ok && cur === 'USD' && FB > 0 && FN > 0;
  const wonG = fxOn ? krwBreakEvenGain(A, P, FB, FN) : 0;

  // 물타기
  const canSim = under && Q > 0;
  const invested = A * Q;
  const addAmt = num(add);
  const addQty = canSim ? addAmt / P : 0; // 소수점 매수 기준
  const newAvg = canSim ? averageDown(A, Q, P, addQty) : A;
  const newRet = canSim ? P / newAvg - 1 : ret;
  const newG = canSim ? breakEvenGain(newAvg, P) : g;
  const sliderMax = Math.round(invested * 3); // 지금 넣은 돈의 3배까지
  const quick = [0.5, 1, 2].map((k) => ({ k, amt: Math.round(invested * k) }));

  // 공유
  const line = !ok
    ? ''
    : under
      ? `${name}(${L}배) 지금 ${pct(ret)} · 본전까지 ETF ${pct(g)}, ${underlying} 기준 ${rangeText(g)} 필요(추정)` +
        (canSim && addAmt > 0 ? ` · ${money(addAmt, cur)} 물타면 ETF ${pct(newG)}로 줄어듦` : '')
      : `${name}(${L}배) 지금 ${pct(ret)} · 이미 본전 위`;

  const say = (text: string) => setNotice([text, line]);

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

  const unit = cur === 'USD' ? '달러' : '원';
  const toast = notice[1] === line ? notice[0] : '';

  return (
    <main className="mx-auto max-w-md space-y-3 px-4 pt-6 pb-36 break-keep text-[#191f28]">
      <header className="px-1 pt-2 pb-3">
        <p className="text-[15px] font-semibold text-[#3182f6]">레버리지 ETF 본전 계산기</p>
        <h1 className="mt-1 text-[26px] leading-tight font-bold tracking-tight">
          본주가 몇 % 올라야
          <br />
          탈출할까?
        </h1>
      </header>

      {/* 1. 입력 */}
      <Card className="space-y-4">
        <div className="-mx-5 flex gap-2 overflow-x-auto px-5 pb-1 [scrollbar-width:none]">
          {PRESETS.map((p) => (
            <button
              key={p.ticker}
              type="button"
              aria-pressed={ticker === p.ticker}
              onClick={() => setTicker(p.ticker)}
              className={`min-h-11 shrink-0 rounded-full px-4 text-[15px] font-bold transition ${
                ticker === p.ticker ? 'bg-[#191f28] text-white' : 'bg-[#f2f4f6] text-[#4e5968]'
              }`}
            >
              {p.ticker}
              <span className="ml-1 text-[13px] font-medium opacity-60">{p.leverage}x</span>
            </button>
          ))}
          <button
            type="button"
            aria-pressed={!preset}
            onClick={() => setTicker(CUSTOM)}
            className={`min-h-11 shrink-0 rounded-full px-4 text-[15px] font-bold transition ${
              !preset ? 'bg-[#191f28] text-white' : 'bg-[#f2f4f6] text-[#4e5968]'
            }`}
          >
            {CUSTOM}
          </button>
        </div>

        {preset ? (
          <p className="text-[14px] text-[#8b95a1]">
            {preset.underlying}를 하루 {preset.leverage}배로 따라가요
          </p>
        ) : (
          <div className="flex gap-2">
            <input
              type="text"
              aria-label="종목 이름"
              value={customName}
              onChange={(e) => setCustomName(e.target.value)}
              placeholder="종목 이름 (선택)"
              className="min-w-0 flex-1 rounded-2xl bg-[#f2f4f6] px-4 text-[16px] font-semibold outline-none placeholder:font-medium placeholder:text-[#b0b8c1] focus:ring-2 focus:ring-[#3182f6]"
            />
            <div className="w-40">
              <Seg
                label="배수"
                value={customL}
                onChange={setCustomL}
                options={([1, 2, 3] as const).map((n) => ({ value: n, label: `${n}x` }))}
              />
            </div>
          </div>
        )}

        <div className="grid grid-cols-2 gap-2">
          <NumField label="평단가" unit={unit} value={avg} onChange={edit(setAvg)} placeholder="0" />
          <NumField label="현재가" unit={unit} value={price} onChange={edit(setPrice)} placeholder="0" />
        </div>
        <div className="grid grid-cols-2 gap-2">
          <NumField label="보유 수량" unit="주" value={qty} onChange={edit(setQty)} placeholder="0" />
          <div className="flex flex-col justify-center gap-1">
            <span className="px-1 text-[13px] text-[#8b95a1]">가격 단위</span>
            <Seg
              label="가격 단위"
              value={cur}
              onChange={setCur}
              options={[
                { value: 'USD', label: '달러' },
                { value: 'KRW', label: '원화' },
              ]}
            />
          </div>
        </div>
      </Card>

      {/* 2. 결과 (핵심) */}
      <Card>
        {!ok ? (
          <p className="py-6 text-center text-[#8b95a1]">평단가와 현재가를 넣으면 바로 계산돼요</p>
        ) : (
          <>
            <div className="flex items-center justify-between">
              <span className={`rounded-full bg-[#f2f4f6] px-3 py-1 text-[14px] font-bold tabular-nums ${tone(ret)}`}>
                지금 {pct(ret)}
                {Q > 0 && <span className="ml-1 font-semibold">· {signedMoney(Q * (P - A), cur)}</span>}
              </span>
              {isExample && (
                <span className="rounded-full bg-[#fff4e5] px-2.5 py-1 text-[12px] font-bold text-[#f08c00]">예시 숫자</span>
              )}
            </div>

            {under ? (
              <>
                <p className="mt-5 text-[15px] text-[#6b7684]">
                  {name} 탈출하려면 {underlying}가
                </p>
                <p className="mt-1 text-[34px] leading-tight font-bold tracking-tight tabular-nums">
                  {rangeText(g, 1)}
                </p>
                <p className="text-[15px] text-[#6b7684]">올라야 해요</p>

                <div className="mt-5 grid grid-cols-2 gap-2">
                  <div className="rounded-2xl bg-[#f2f4f6] p-3">
                    <p className="text-[13px] text-[#8b95a1]">ETF는</p>
                    <p className="text-[18px] font-bold tabular-nums">{pct(g)}</p>
                  </div>
                  <div className="rounded-2xl bg-[#f2f4f6] p-3">
                    <p className="text-[13px] text-[#8b95a1]">{L > 1 ? `단순히 ÷${L} 하면` : '본주도 똑같이'}</p>
                    <p className="text-[18px] font-bold tabular-nums">{pct(underlyingSimple(g, L))}</p>
                  </div>
                </div>

                <p className="mt-4 text-[13px] leading-relaxed text-[#8b95a1]">
                  {L > 1 ? (
                    <>
                      작은 쪽은 흔들림 없이 쭉 오를 때, 큰 쪽은 {assumption}이에요. 일일 리밸런싱 근사식이고 운용보수·조달 비용은 빠져 있어요.{' '}
                      <button
                        type="button"
                        onClick={() => optionsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
                        className="font-semibold text-[#3182f6]"
                      >
                        가정 바꾸기
                      </button>
                    </>
                  ) : (
                    '1배 상품은 끌림이 없어서 ETF와 본주가 같은 폭으로 올라야 해요.'
                  )}
                </p>
              </>
            ) : (
              <p className="mt-5 text-[22px] font-bold">이미 본전 위예요 🎉</p>
            )}
          </>
        )}
      </Card>

      {/* 3. 물타기 */}
      {canSim && (
        <Card className="space-y-4">
          <div>
            <h2 className="text-[17px] font-bold">물 좀 타면 얼마나 줄어들까?</h2>
            <p className="mt-3 text-[13px] text-[#8b95a1]">본전까지 ETF 필요 반등</p>
            {addAmt > 0 ? (
              <p className="text-[28px] font-bold tabular-nums">
                <span className="text-[#b0b8c1]">{pct(g, 0)}</span>
                <span className="mx-2 text-[#b0b8c1]">→</span>
                <span className="text-[#3182f6]">{pct(newG, 1)}</span>
              </p>
            ) : (
              <p className="text-[28px] font-bold tabular-nums">
                {pct(g, 0)}
                <span className="ml-2 align-middle text-[14px] font-medium text-[#8b95a1]">아래에서 금액을 골라 보세요</span>
              </p>
            )}
          </div>

          <div className="flex gap-2">
            {quick.map(({ k, amt }) => (
              <button
                key={k}
                type="button"
                aria-pressed={addAmt === amt}
                onClick={() => setAdd(String(amt))}
                className={`min-h-11 flex-1 rounded-2xl text-[14px] font-semibold transition ${
                  addAmt === amt ? 'bg-[#e8f3ff] text-[#3182f6]' : 'bg-[#f2f4f6] text-[#4e5968]'
                }`}
              >
                {k === 1 ? '원금만큼' : k < 1 ? '원금 절반' : '원금 2배'}
                <span className="block text-[12px] font-medium opacity-70">{short(amt, cur)}</span>
              </button>
            ))}
          </div>

          <div>
            <div className="flex items-baseline justify-between">
              <span className="text-[14px] text-[#8b95a1]">더 넣을 돈</span>
              <span className="text-[17px] font-bold tabular-nums">{money(addAmt, cur)}</span>
            </div>
            <input
              type="range"
              aria-label="추가 투입 금액"
              min={0}
              max={sliderMax}
              step={Math.max(1, Math.round(sliderMax / 100))}
              value={Math.min(addAmt, sliderMax)}
              onChange={(e) => setAdd(e.target.value)}
              className="mt-2 h-8 w-full accent-[#3182f6]"
            />
          </div>
          <NumField label="직접 입력" unit={unit} value={add} onChange={setAdd} placeholder="0" />

          <div className="space-y-2">
            <Bar label="지금" text={pct(g)} ratio={1} color="bg-[#d1d6db]" />
            <Bar label="물 탄 뒤" text={pct(newG)} ratio={newG / g} color="bg-[#3182f6]" />
          </div>

          <div className="rounded-2xl bg-[#f9fafb] px-4 py-3">
            <Row label="평단가" value={`${money(A, cur)} → ${money(newAvg, cur)}`} />
            <Row label="손실률" value={`${pct(ret)} → ${pct(newRet)}`} className="text-[#3182f6]" />
            <Row label="본주 필요 상승" value={rangeText(newG)} />
          </div>
          <p className="text-[12px] text-[#8b95a1]">
            현재가에 약 {addQty.toLocaleString('en-US', { maximumFractionDigits: 2 })}주를 더 사는 것으로 봤어요(소수점 매수 기준).
            수수료·세금은 빠져 있어요.
          </p>
        </Card>
      )}

      {/* 4. 가정 바꾸기 */}
      <section ref={optionsRef} className="scroll-mt-4 space-y-5 rounded-[28px] bg-white p-5">
        <h2 className="text-[17px] font-bold">더 정확하게 계산하기</h2>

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
          <Seg label="회복 기간" value={months} onChange={setMonths} options={PERIODS.map((m) => ({ value: m, label: `${m}개월` }))} />
        </div>
        {L > 1 && (
          <p className="rounded-2xl bg-[#f9fafb] p-3 text-[13px] leading-relaxed text-[#6b7684]">
            출렁임이 크고 오래 걸릴수록 본주가 더 많이 올라야 해요. 본주가 -10% 뒤 +11.1%로 제자리에 와도 {L}배 ETF는{' '}
            <b className="text-[#3182f6]">{pct(leveragedPath([-0.1, 1 / 0.9 - 1], L))}</b>예요.
          </p>
        )}

        <details className="group border-t border-[#f2f4f6] pt-4">
          <summary className="flex cursor-pointer list-none items-center justify-between [&::-webkit-details-marker]:hidden">
            <span>
              <span className="block font-bold">환율까지 따져보기</span>
              <span className="block text-[13px] text-[#8b95a1]">살 때와 지금 환율이 다르면 원화 손익이 달라져요</span>
            </span>
            <span aria-hidden className="text-[#b0b8c1] transition-transform group-open:rotate-180">
              ▾
            </span>
          </summary>
          <div className="mt-4 space-y-3">
            {cur === 'KRW' ? (
              <p className="text-[14px] text-[#8b95a1]">
                원화로 적은 가격에는 환율이 이미 들어 있어요. 환율을 따로 따져보려면 가격 단위를 달러로 바꿔 주세요.
              </p>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-2">
                  <NumField label="살 때 평균 환율" unit="원" value={fxBuy} onChange={setFxBuy} placeholder="1350" />
                  <NumField label="지금(예상) 환율" unit="원" value={fxNow} onChange={setFxNow} placeholder="1400" />
                </div>
                {fxOn ? (
                  <div className="rounded-2xl bg-[#f9fafb] px-4 py-3">
                    <Row label="원화 수익률" value={pct((P * FN) / (A * FB) - 1)} className={tone(P * FN - A * FB)} />
                    {Q > 0 && (
                      <Row label="원화 실제 손익" value={signedMoney(krwPnl(Q, A, P, FB, FN), 'KRW')} className={tone(P * FN - A * FB)} />
                    )}
                    {wonG > 0 ? (
                      <>
                        <Row label="원화 본전까지 ETF" value={pct(wonG)} />
                        <Row label="본주 필요 상승" value={rangeText(wonG)} />
                        <p className="pt-1 text-[12px] text-[#8b95a1]">ETF 달러 가격이 올라야 하는 폭이에요. 환율은 입력한 값에 머문다고 봤어요.</p>
                      </>
                    ) : (
                      <p className="pt-1 text-[14px] text-[#6b7684]">원화로는 이미 본전 위예요.</p>
                    )}
                  </div>
                ) : (
                  <p className="text-[13px] text-[#8b95a1]">환율 두 개를 넣으면 원화 기준으로 계산돼요.</p>
                )}
              </>
            )}
          </div>
        </details>
      </section>

      {/* 5. 공유 카드 미리보기 (이 div 가 그대로 PNG 가 된다) */}
      {ok && (
        <section className="space-y-3 pt-3">
          <h2 className="px-1 text-[17px] font-bold">공유 카드 미리보기</h2>
          <div ref={cardRef} className="rounded-[28px] bg-[#3182f6] p-3">
            <div className="space-y-3 rounded-[22px] bg-white p-5">
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-[20px] font-bold">{name}</p>
                  <p className="text-[12px] text-[#8b95a1]">
                    {underlying} {L}배
                  </p>
                </div>
                <span className="text-[12px] font-semibold text-[#3182f6]">내 탈출 조건</span>
              </div>
              <div>
                <p className="text-[13px] text-[#8b95a1]">{under ? '현재 손실률' : '현재 수익률'}</p>
                <p className={`text-[36px] leading-tight font-bold tabular-nums ${tone(ret)}`}>{pct(ret)}</p>
              </div>
              {under ? (
                <>
                  <Row label="본전까지 ETF" value={pct(g)} />
                  <Row label="본주 기준" value={rangeText(g)} />
                  {addAmt > 0 && canSim && (
                    <div className="rounded-2xl bg-[#e8f3ff] px-3 py-2">
                      <p className="text-[13px] font-bold text-[#3182f6]">{money(addAmt, cur)} 물타면</p>
                      <Row label="평단가" value={`${money(A, cur)} → ${money(newAvg, cur)}`} />
                      <Row label="필요 반등" value={`${pct(g)} → ${pct(newG)}`} />
                    </div>
                  )}
                </>
              ) : (
                <p className="text-[#6b7684]">이미 본전 위예요.</p>
              )}
              <p className="text-[11px] leading-relaxed text-[#b0b8c1]">
                {under && L > 1 && `추정 구간: ${assumption}. `}참고용 시뮬레이션이며 투자 권유가 아닙니다.
              </p>
            </div>
          </div>
          <p className="rounded-2xl bg-white p-4 text-[14px] leading-relaxed text-[#4e5968] select-all">{line}</p>
        </section>
      )}

      {/* 수익화 자리: 지금은 비어 있다. components/Slots.tsx 참고 */}
      <AdSlot />
      <SupportLink />

      <footer className="px-1 pt-4 text-[12px] leading-relaxed text-[#8b95a1]">
        이 계산기는 참고용 시뮬레이션이며 매수·매도 권유가 아닙니다. 실제 결과는 운용보수, 환율, 시장 상황에 따라 달라질 수
        있어요.
      </footer>

      {/* 한 손 조작용 하단 고정 버튼 */}
      {ok && (
        <div className="fixed inset-x-0 bottom-0 z-10 bg-gradient-to-t from-[#f2f4f6] via-[#f2f4f6] to-transparent px-4 pt-6 pb-[max(16px,env(safe-area-inset-bottom))]">
          <div className="mx-auto max-w-md">
            <p role="status" className="mb-2 text-center text-[14px] font-semibold text-[#3182f6] empty:hidden">
              {toast}
            </p>
            <div className="grid grid-cols-[1fr_auto] gap-2">
              <button
                type="button"
                onClick={savePng}
                className="min-h-14 rounded-2xl bg-[#3182f6] text-[17px] font-bold text-white active:bg-[#1b64da]"
              >
                내 탈출 조건 카드 저장
              </button>
              <button
                type="button"
                onClick={copyLine}
                className="min-h-14 rounded-2xl bg-[#e8f3ff] px-5 text-[17px] font-bold text-[#3182f6] active:bg-[#d0e6ff]"
              >
                한 줄로 복사
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
