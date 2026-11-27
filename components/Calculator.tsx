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

// ── 숫자 표기 ──────────────────────────────────────────────
const num = (s: string) => Number(s.replace(/,/g, '')) || 0;
const pct = (x: number) => `${x > 0 ? '+' : ''}${(x * 100).toFixed(2)}%`;
const money = (x: number, c: Cur) =>
  c === 'USD'
    ? `$${x.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
    : `${Math.round(x).toLocaleString('en-US')}원`;
const signedMoney = (x: number, c: Cur) => `${x > 0 ? '+' : x < 0 ? '-' : ''}${money(Math.abs(x), c)}`;
// 한국 증권앱 관례: 오르면 빨강, 내리면 파랑
const tone = (x: number) => (x > 0 ? 'text-red-500' : x < 0 ? 'text-blue-600' : 'text-slate-900');

// ── 작은 부품 ──────────────────────────────────────────────
function Card({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <section className="space-y-4 rounded-3xl bg-white p-5">
      {title && <h2 className="text-lg font-bold">{title}</h2>}
      {children}
    </section>
  );
}

function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={`min-h-11 rounded-full px-4 text-[15px] font-semibold transition-colors ${
        on ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600'
      }`}
    >
      {children}
    </button>
  );
}

function Field(props: { label: string; unit: string; value: string; onChange: (v: string) => void; placeholder?: string }) {
  return (
    <label className="block">
      <span className="text-sm text-slate-500">{props.label}</span>
      <span className="mt-1 flex items-center rounded-2xl bg-slate-100 px-4 focus-within:ring-2 focus-within:ring-blue-500">
        <input
          type="text"
          inputMode="decimal"
          autoComplete="off"
          value={props.value}
          onChange={(e) => props.onChange(e.target.value)}
          placeholder={props.placeholder}
          className="w-full min-w-0 bg-transparent py-3.5 text-lg font-semibold outline-none placeholder:font-normal placeholder:text-slate-400"
        />
        <span className="ml-2 shrink-0 text-slate-500">{props.unit}</span>
      </span>
    </label>
  );
}

// 접이식 옵션은 브라우저 기본 <details>로 충분하다
function Fold({ title, hint, children }: { title: string; hint: string; children: ReactNode }) {
  return (
    <details className="group rounded-3xl bg-white">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 p-5 [&::-webkit-details-marker]:hidden">
        <span>
          <span className="block font-bold">{title}</span>
          <span className="block text-sm text-slate-500">{hint}</span>
        </span>
        <span aria-hidden className="text-xl text-slate-400 transition-transform group-open:rotate-180">
          ⌄
        </span>
      </summary>
      <div className="space-y-4 px-5 pb-5">{children}</div>
    </details>
  );
}

function Row({ label, value, className = '' }: { label: string; value: string; className?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <span className="text-sm text-slate-500">{label}</span>
      <span className={`text-right font-bold whitespace-nowrap tabular-nums ${className}`}>{value}</span>
    </div>
  );
}

function Bar({ label, text, ratio, color }: { label: string; text: string; ratio: number; color: string }) {
  return (
    <div className="flex items-center gap-3 text-sm">
      <span className="w-14 shrink-0 text-slate-500">{label}</span>
      <span className="h-3 flex-1 overflow-hidden rounded-full bg-slate-100">
        <span
          className={`block h-full rounded-full transition-[width] duration-200 ${color}`}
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
  const [avg, setAvg] = useState('');
  const [price, setPrice] = useState('');
  const [qty, setQty] = useState('');
  const [fxBuy, setFxBuy] = useState('');
  const [fxNow, setFxNow] = useState('');
  const [vol, setVol] = useState(1);
  const [months, setMonths] = useState(6);
  const [add, setAdd] = useState('');
  const [notice, setNotice] = useState(['', '']); // [안내 문구, 그때의 한 줄 요약]
  const cardRef = useRef<HTMLDivElement>(null);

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
  const rangeText = (gain: number) => {
    const lo = pct(underlyingRealistic(gain, L));
    return L === 1 ? lo : `${lo} ~ ${pct(underlyingRealistic(gain, L, sigma, years))}`;
  };
  const assumption = `연 변동성 ${sigma * 100}%(${volLabel}) · 회복 ${months}개월 가정`;

  // 환율 (달러로 입력했을 때만 의미가 있다)
  const FB = num(fxBuy);
  const FN = num(fxNow);
  const fxOn = ok && cur === 'USD' && FB > 0 && FN > 0;
  const wonG = fxOn ? krwBreakEvenGain(A, P, FB, FN) : 0;

  // 물타기
  const canSim = under && Q > 0;
  const addAmt = num(add);
  const addQty = canSim ? addAmt / P : 0; // 소수점 매수 기준
  const newAvg = canSim ? averageDown(A, Q, P, addQty) : A;
  const newRet = canSim ? P / newAvg - 1 : ret;
  const newG = canSim ? breakEvenGain(newAvg, P) : g;
  const sliderMax = Math.round(A * Q * 3); // 지금 넣은 돈의 3배까지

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
      say('이미지로 저장했어요.');
    } catch {
      say('이미지 저장이 막혀 있어요. 화면을 캡처해 주세요.');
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
      if (!done) return say('복사가 막혀 있어요. 아래 문장을 길게 눌러 복사해 주세요.');
    }
    say('한 줄 요약을 복사했어요.');
  };

  const unit = cur === 'USD' ? '달러' : '원';

  return (
    <main className="mx-auto max-w-md space-y-3 px-4 pt-8 pb-16 break-keep">
      <header className="px-1 pb-2">
        <h1 className="text-[22px] font-bold tracking-tight">레버리지 ETF 본전·탈출 계산기</h1>
        <p className="mt-1 text-slate-500">물린 레버리지 ETF, 본주가 몇 % 올라야 탈출할까?</p>
      </header>

      {/* 1. 입력 */}
      <Card title="어떤 종목에 물렸나요?">
        <div className="flex flex-wrap gap-2">
          {PRESETS.map((p) => (
            <Chip key={p.ticker} on={ticker === p.ticker} onClick={() => setTicker(p.ticker)}>
              {p.ticker} <span className="font-normal opacity-70">{p.leverage}x</span>
            </Chip>
          ))}
          <Chip on={!preset} onClick={() => setTicker(CUSTOM)}>
            {CUSTOM}
          </Chip>
        </div>

        {preset ? (
          <p className="text-sm text-slate-500">
            {preset.underlying}를 하루 {preset.leverage}배로 따라가요.
          </p>
        ) : (
          <div className="space-y-3">
            <label className="block">
              <span className="text-sm text-slate-500">종목 이름 (안 적어도 돼요)</span>
              <input
                type="text"
                value={customName}
                onChange={(e) => setCustomName(e.target.value)}
                placeholder="예: FNGU"
                className="mt-1 w-full rounded-2xl bg-slate-100 px-4 py-3.5 text-lg font-semibold outline-none placeholder:font-normal placeholder:text-slate-400 focus:ring-2 focus:ring-blue-500"
              />
            </label>
            <div className="flex gap-2">
              {([1, 2, 3] as const).map((n) => (
                <Chip key={n} on={customL === n} onClick={() => setCustomL(n)}>
                  {n}x
                </Chip>
              ))}
            </div>
          </div>
        )}

        <div className="flex items-center justify-between pt-1">
          <span className="text-sm text-slate-500">가격 단위</span>
          <div className="flex shrink-0 rounded-full bg-slate-100 p-1 whitespace-nowrap">
            {(['USD', 'KRW'] as const).map((c) => (
              <button
                key={c}
                type="button"
                aria-pressed={cur === c}
                onClick={() => setCur(c)}
                className={`min-h-9 rounded-full px-4 text-sm font-semibold ${
                  cur === c ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'
                }`}
              >
                {c === 'USD' ? '달러' : '원화'}
              </button>
            ))}
          </div>
        </div>

        <Field label="평단가" unit={unit} value={avg} onChange={setAvg} placeholder={cur === 'USD' ? '예: 30' : '예: 42000'} />
        <Field label="현재가" unit={unit} value={price} onChange={setPrice} placeholder={cur === 'USD' ? '예: 15' : '예: 21000'} />
        <Field label="보유 수량" unit="주" value={qty} onChange={setQty} placeholder="예: 100" />
      </Card>

      {/* 접이식 옵션 1: 환율 */}
      <Fold title="환율까지 따져보기" hint="살 때와 지금 환율이 다르면 원화 손익이 달라져요">
        {cur === 'KRW' ? (
          <p className="text-sm text-slate-500">
            원화로 적은 가격에는 환율이 이미 들어 있어요. 환율을 따로 따져보려면 위에서 달러로 바꿔 주세요.
          </p>
        ) : (
          <>
            <Field label="살 때 평균 환율" unit="원/달러" value={fxBuy} onChange={setFxBuy} placeholder="예: 1350" />
            <Field label="지금(또는 예상) 환율" unit="원/달러" value={fxNow} onChange={setFxNow} placeholder="예: 1400" />
            {fxOn ? (
              <div className="space-y-2 rounded-2xl bg-slate-50 p-4">
                <Row label="원화 수익률" value={pct((P * FN) / (A * FB) - 1)} className={tone(P * FN - A * FB)} />
                {Q > 0 && (
                  <Row
                    label="원화 실제 손익"
                    value={signedMoney(krwPnl(Q, A, P, FB, FN), 'KRW')}
                    className={tone(P * FN - A * FB)}
                  />
                )}
                {wonG > 0 ? (
                  <>
                    <Row label="원화 본전까지 ETF가" value={pct(wonG)} />
                    <Row label="본주 기준 (추정)" value={rangeText(wonG)} />
                    <p className="text-xs text-slate-400">
                      ETF 달러 가격이 올라야 하는 폭이에요. 환율이 입력한 값에 머문다고 봤어요.
                    </p>
                  </>
                ) : (
                  <p className="text-sm text-slate-500">원화로는 이미 본전 위예요.</p>
                )}
              </div>
            ) : (
              <p className="text-sm text-slate-400">평단가·현재가와 환율 두 개를 넣으면 원화 기준으로 계산돼요.</p>
            )}
          </>
        )}
      </Fold>

      {/* 접이식 옵션 2: 변동성 끌림 */}
      <Fold title="오르락내리락하면 더 멀어져요" hint="변동성 끌림(음의 복리)을 보수적으로 반영해요">
        <div>
          <div className="flex items-baseline justify-between">
            <span className="text-sm text-slate-500">본주가 얼마나 출렁일까요?</span>
            <span className="font-bold">
              {volLabel} <span className="font-normal text-slate-500">연 {sigma * 100}%</span>
            </span>
          </div>
          <input
            type="range"
            aria-label="본주 변동성"
            min={0}
            max={VOL_LEVELS.length - 1}
            step={1}
            value={vol}
            onChange={(e) => setVol(Number(e.target.value))}
            className="mt-3 h-8 w-full accent-blue-500"
          />
          <div className="flex justify-between text-xs text-slate-400">
            {VOL_LEVELS.map((v) => (
              <span key={v.label}>
                {v.label} {v.sigma * 100}%
              </span>
            ))}
          </div>
        </div>
        <div>
          <span className="text-sm text-slate-500">본전까지 얼마나 걸릴 것 같나요?</span>
          <div className="mt-2 flex gap-2">
            {PERIODS.map((m) => (
              <Chip key={m} on={months === m} onClick={() => setMonths(m)}>
                {m}개월
              </Chip>
            ))}
          </div>
        </div>
        <p className="text-xs leading-relaxed text-slate-400">
          출렁임이 크고 오래 걸릴수록 본주가 더 많이 올라야 해요.
          {L > 1 &&
            ` 예를 들어 본주가 -10% 뒤 +11.1%로 제자리에 와도 ${L}배 ETF는 ${pct(leveragedPath([-0.1, 1 / 0.9 - 1], L))}예요.`}
        </p>
      </Fold>

      {/* 2. 결과 */}
      <Card title="지금 내 상황">
        {!ok ? (
          <p className="text-slate-400">평단가와 현재가를 넣으면 바로 계산돼요.</p>
        ) : (
          <>
            <div>
              <p className="text-sm text-slate-500">
                {name} · {L}배 · 현재 수익률
              </p>
              <p className={`text-4xl font-bold tabular-nums ${tone(ret)}`}>{pct(ret)}</p>
              {Q > 0 && (
                <p className={`mt-1 font-semibold tabular-nums ${tone(ret)}`}>
                  평가손익 {signedMoney(Q * (P - A), cur)}
                </p>
              )}
            </div>
            {under ? (
              <>
                <Row label="본전까지 ETF가" value={pct(g)} className="text-xl" />
                <hr className="border-slate-100" />
                <h3 className="font-bold">본주가 몇 % 올라야 탈출할까?</h3>
                {L > 1 && <Row label={`단순 계산 (÷ ${L})`} value={pct(underlyingSimple(g, L))} />}
                <Row label={L > 1 ? '현실 추정' : '필요 상승률'} value={rangeText(g)} className="text-xl text-slate-900" />
                <p className="text-xs leading-relaxed text-slate-400">
                  {L > 1
                    ? `추정 구간: 낮은 쪽은 흔들림 없이 쭉 오를 때, 높은 쪽은 ${assumption}. 일일 리밸런싱 근사식이고 운용보수·조달 비용은 빠져 있어요.`
                    : '1배 상품은 끌림이 없어서 ETF와 본주가 같은 폭으로 올라야 해요.'}
                </p>
              </>
            ) : (
              <p className="text-slate-500">이미 본전 위예요. 더 오르지 않아도 본전은 넘겼어요.</p>
            )}
          </>
        )}
      </Card>

      {/* 물타기 시뮬레이터 */}
      <Card title="물 좀 타면 얼마나 줄어들까?">
        {!canSim ? (
          <p className="text-slate-400">
            {ok && !under ? '지금은 본전 위라 물타기 계산이 필요 없어요.' : '평단가·현재가·보유 수량을 넣으면 계산돼요.'}
          </p>
        ) : (
          <>
            <div>
              <div className="flex items-baseline justify-between">
                <span className="text-sm text-slate-500">더 넣을 돈</span>
                <span className="text-xl font-bold tabular-nums">{money(addAmt, cur)}</span>
              </div>
              <input
                type="range"
                aria-label="추가 투입 금액"
                min={0}
                max={sliderMax}
                step={Math.max(1, Math.round(sliderMax / 100))}
                value={Math.min(addAmt, sliderMax)}
                onChange={(e) => setAdd(e.target.value)}
                className="mt-3 h-8 w-full accent-blue-500"
              />
              <div className="flex justify-between text-xs text-slate-400">
                <span>0</span>
                <span>지금 넣은 돈의 3배 {money(sliderMax, cur)}</span>
              </div>
            </div>
            <Field label="직접 입력" unit={unit} value={add} onChange={setAdd} placeholder="슬라이더 대신 금액을 적어도 돼요" />

            <div className="space-y-2 rounded-2xl bg-slate-50 p-4">
              <Row label="새 평단가" value={`${money(A, cur)} → ${money(newAvg, cur)}`} />
              <Row label="새 손실률" value={`${pct(ret)} → ${pct(newRet)}`} className="text-blue-600" />
              <Row label="탈출까지 ETF" value={`${pct(g)} → ${pct(newG)}`} />
              <Row label="탈출까지 본주 (추정)" value={rangeText(newG)} />
            </div>

            <div className="space-y-2">
              <p className="text-sm font-semibold">본전까지 필요한 반등</p>
              <Bar label="지금" text={pct(g)} ratio={1} color="bg-slate-300" />
              <Bar label="물 탄 뒤" text={pct(newG)} ratio={newG / g} color="bg-blue-500" />
            </div>
            <p className="text-xs text-slate-400">
              현재가에 약 {addQty.toLocaleString('en-US', { maximumFractionDigits: 2 })}주를 더 사는 것으로 봤어요(소수점 매수 기준).
              수수료·세금은 빠져 있어요.
            </p>
          </>
        )}
      </Card>

      {/* 3. 공유 카드 */}
      {ok && (
        <Card title="내 탈출 조건 카드">
          {/* 이 div 가 그대로 PNG 가 된다 */}
          <div ref={cardRef} className="bg-slate-100 p-3">
            <div className="space-y-3 rounded-3xl bg-white p-5">
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-xl font-bold">{name}</p>
                  <p className="text-xs text-slate-400">
                    {underlying} {L}배
                  </p>
                </div>
                <span className="text-xs text-slate-400">내 탈출 조건</span>
              </div>
              <div>
                <p className="text-sm text-slate-500">{under ? '현재 손실률' : '현재 수익률'}</p>
                <p className={`text-4xl font-bold tabular-nums ${tone(ret)}`}>{pct(ret)}</p>
              </div>
              {under ? (
                <>
                  <Row label="본전까지 ETF가" value={pct(g)} />
                  <Row label="본주 기준" value={rangeText(g)} />
                  {addAmt > 0 && canSim && (
                    <div className="space-y-2 rounded-2xl bg-blue-50 p-3 text-sm">
                      <p className="font-semibold text-blue-700">{money(addAmt, cur)} 물타면</p>
                      <Row label="평단가" value={`${money(A, cur)} → ${money(newAvg, cur)}`} />
                      <Row label="필요 반등" value={`${pct(g)} → ${pct(newG)}`} />
                    </div>
                  )}
                </>
              ) : (
                <p className="text-slate-500">이미 본전 위예요.</p>
              )}
              <p className="text-[11px] leading-relaxed text-slate-400">
                {under && L > 1 && `추정 구간: ${assumption}. `}참고용 시뮬레이션이며 투자 권유가 아닙니다.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={savePng} className="min-h-13 rounded-2xl bg-blue-500 font-bold text-white active:bg-blue-600">
              내 탈출 조건 카드 저장
            </button>
            <button type="button" onClick={copyLine} className="min-h-13 rounded-2xl bg-slate-100 font-bold text-slate-700 active:bg-slate-200">
              한 줄로 복사
            </button>
          </div>
          <p role="status" className="text-center text-sm text-blue-600 empty:hidden">
            {notice[1] === line ? notice[0] : ''}
          </p>
          <p className="rounded-2xl bg-slate-50 p-3 text-sm leading-relaxed text-slate-600 select-all">{line}</p>
        </Card>
      )}

      {/* 수익화 자리: 지금은 비어 있다. components/Slots.tsx 참고 */}
      <AdSlot />
      <SupportLink />

      <footer className="px-1 pt-4 text-xs leading-relaxed text-slate-400">
        이 계산기는 참고용 시뮬레이션이며 매수·매도 권유가 아닙니다. 실제 결과는 운용보수, 환율, 시장 상황에 따라 달라질 수
        있어요.
      </footer>
    </main>
  );
}
