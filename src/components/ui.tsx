import { useEffect, useId, useState, type ReactNode, type ButtonHTMLAttributes } from 'react';
import type { Confidence, StepInfo, TechRow, Tone } from '../data/types';
import { StateGlyph } from './icons';
import { LogoMark } from './LogoMark';

/* ---------- Угловые метки и рамка-«прибор» ---------- */
export function Ticks() {
  return (<><i className="tick tl" /><i className="tick tr" /><i className="tick bl" /><i className="tick br" /></>);
}

/* ---------- Logo ---------- */
export function Logo() {
  return (
    <span className="logo">
      <span className="logo-mark" aria-hidden="true"><LogoMark size={56} /></span>
      <span className="logo-rule" aria-hidden="true" />
      <span className="logo-word">Cause</span>
    </span>
  );
}

/* ---------- Button ---------- */
interface BtnProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  kind?: 'primary' | 'secondary' | 'ghost';
}
export function Button({ kind = 'primary', className = '', children, ...rest }: BtnProps) {
  return <button type="button" className={`btn btn-${kind} ${className}`} {...rest}>{children}</button>;
}

/* ---------- Checkbox ---------- */
export function Checkbox({ checked, onChange, children }: { checked: boolean; onChange: () => void; children: ReactNode }) {
  const id = useId();
  return (
    <label className="checkbox" htmlFor={id}>
      <input id={id} type="checkbox" checked={checked} onChange={onChange} />
      <span className="checkbox-box" aria-hidden="true">
        {checked && (<svg viewBox="0 0 24 24" width="24" height="24"><path className="checkbox-tick" pathLength={1} d="M6 12.5l4 4 8-9" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" /></svg>)}
      </span>
      <span className="t-label">{children}</span>
    </label>
  );
}

/* ---------- Input ---------- */
export function Input(props: { label: string; hint?: string; error?: string; value: string; onChange: (v: string) => void; onEnter?: () => void; placeholder?: string }) {
  const id = useId();
  const descId = `${id}-d`;
  return (
    <div className="field">
      <label htmlFor={id} className="t-owner">{props.label}</label>
      <input
        id={id}
        className={`input${props.error ? ' is-error' : ''}`}
        value={props.value}
        placeholder={props.placeholder}
        autoComplete="off" spellCheck={false}
        aria-invalid={props.error ? true : undefined}
        aria-describedby={descId}
        onChange={(e) => props.onChange(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter') props.onEnter?.(); }}
      />
      <p id={descId} className={`field-hint ${props.error ? 'is-error' : ''}`} role={props.error ? 'alert' : undefined}>
        {props.error && <span className="field-glyph" aria-hidden="true">!</span>}
        <span className="t-body-s">{props.error ?? props.hint}</span>
      </p>
    </div>
  );
}

/* ---------- InfoCell ---------- */
export function InfoCell({ label, index, children }: { label: string; index: string; children: ReactNode }) {
  return (
    <div className="info-cell">
      <div className="info-head"><i className="info-marker" aria-hidden="true" /><span className="t-mono-b info-label">{label}</span><span className="t-mono" aria-hidden="true">{index}</span></div>
      <p className="t-body">{children}</p>
    </div>
  );
}

/* ---------- Banner ---------- */
export function Banner({ tone = 'info', children }: { tone?: 'info' | 'warning' | 'danger'; children: ReactNode }) {
  return (
    <div className={`banner tone-${tone}`} role="note">
      <span className="banner-mark" aria-hidden="true">{tone === 'info' ? 'i' : '!'}</span>
      <p className="t-body-s">{children}</p>
    </div>
  );
}

/* ---------- DataRow ---------- */
export function DataRow({ param, value, error }: TechRow) {
  return (
    <div className={`data-row${error ? ' is-error' : ''}`}>
      <span className="t-body-s data-param">{param}</span>
      <span className="t-mono-value data-value">{value}{error && <span className="sr-only"> (ошибка)</span>}</span>
    </div>
  );
}

/* ---------- ConfidenceMeter ---------- */
const CONF: Record<Confidence, { n: number; word: string; tone: Tone }> = {
  high: { n: 3, word: 'Высокая', tone: 'success' },
  medium: { n: 2, word: 'Средняя', tone: 'warning' },
  low: { n: 1, word: 'Низкая', tone: 'danger' }
};
export function ConfidenceMeter({ level }: { level: Confidence }) {
  const c = CONF[level];
  return (
    <div className="meter" role="img" aria-label={`Уверенность: ${c.word.toLowerCase()}`}>
      <span className="t-caption meter-label">Уверенность</span>
      <span className="meter-cells" aria-hidden="true">
        {[1, 2, 3].map((i) => (<i key={i} className={i <= c.n ? `fill tone-${c.tone}` : 'empty'} />))}
      </span>
      <span className="t-mono-b meter-word">{c.word}</span>
    </div>
  );
}

/* ---------- CheckStep ---------- */
const WORD: Record<StepInfo['state'], string> = { pending: 'ожидает', running: 'идёт', done: 'готово', failed: 'ошибка', skipped: 'пропущено' };
export function CheckStep({ label, state, note }: StepInfo) {
  return (
    <li className={`check-step st-${state}`}>
      <span className="check-glyph" key={state}><StateGlyph state={state} /></span>
      <span className="t-body check-label">{label}<span className="sr-only">: {WORD[state]}</span></span>
      {note && <span className="t-mono-value check-note">{note}</span>}
    </li>
  );
}

/* ---------- ProgressBar (20 сегментов) ---------- */
export function ProgressBar({ value }: { value: number }) {
  const filled = Math.round(Math.max(0, Math.min(1, value)) * 20);
  return (
    <div className="progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(value * 100)} aria-label="Ход проверки">
      {Array.from({ length: 20 }, (_, i) => (<i key={i} className={i < filled ? 'on' : i === filled && value < 1 ? 'next' : ''} />))}
    </div>
  );
}

/* ---------- Details ---------- */
export function Details({ steps, tech, site }: { steps: StepInfo[]; tech: TechRow[]; site: string }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const fill = (t: string) => t.replaceAll('{site}', site);
  return (
    <section className="details">
      <button type="button" className="details-toggle" aria-expanded={open} aria-controls={id} onClick={() => setOpen((v) => !v)}>
        <span>Подробности</span>
        <svg className="details-chevron" width="10" height="6" viewBox="0 0 10 6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M1 1l4 4 4-4" />
        </svg>
      </button>
      {open && (
        <div id={id} className="details-body">
          <ul className="check-list">{steps.map((s, i) => <CheckStep key={i} label={fill(s.label)} state={s.state} note={s.note && fill(s.note)} />)}</ul>
          <div className="stack-4">
            <p className="t-mono-b muted">Технические данные</p>
            <div>{tech.map((r, i) => <DataRow key={i} {...r} param={fill(r.param)} value={fill(r.value)} />)}</div>
          </div>
        </div>
      )}
    </section>
  );
}

/* Удобный хук: ничего не запоминает, нужен только для hotkeys */
export function useKey(handler: (e: KeyboardEvent) => void) {
  useEffect(() => { window.addEventListener('keydown', handler); return () => window.removeEventListener('keydown', handler); }, [handler]);
}

/* ---------- Heading Group: заголовок + вводный текст, зазор 5 ---------- */
export function HeadingGroup({ title, children, titleRef }: { title: string; children?: ReactNode; titleRef?: React.Ref<HTMLHeadingElement> }) {
  return (
    <div className="heading-group">
      <h1 className="t-title" ref={titleRef} tabIndex={titleRef ? -1 : undefined}>{title}</h1>
      {children && <p className="t-body-l muted">{children}</p>}
    </div>
  );
}
