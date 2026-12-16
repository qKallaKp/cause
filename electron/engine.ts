import { domainToASCII } from 'node:url';
import * as realProbes from './probes';
import type { DohResult, LocalFacts, ProbeResult } from './probes';
import { clockSkewMs } from './probes';
import { classify, type Facts, type TechRow } from './rules';

export type StepState = 'pending' | 'running' | 'done' | 'failed' | 'skipped';
export interface Step { id: string; label: string; state: StepState; note?: string }
export interface LiveResult { id: string; steps: { label: string; state: StepState; note?: string }[]; tech: TechRow[]; vpn: boolean; why: string }

export const POPULAR = ['wikipedia.org', 'cloudflare.com', 'microsoft.com', 'apple.com', 'github.com'];
export const RUSSIAN = ['yandex.ru', 'mail.ru', 'vk.com'];

/** Приводит ввод пользователя к имени хоста или возвращает null. */
export function parseTarget(raw: string): string | null {
  const v = String(raw ?? '').trim();
  if (!v) return '';
  const host = domainToASCII(v.replace(/^https?:\/\//i, '').split(/[/?#]/)[0].replace(/:\d+$/, '').toLowerCase());
  return /^[a-z0-9]([a-z0-9.-]{0,251}[a-z0-9])?$/.test(host) && host.length <= 253 ? host : null;
}

/** «0,4 с» — время шага для подробностей. */
export const formatSeconds = (ms: number): string => `${(Math.max(0, ms) / 1000).toFixed(1).replace('.', ',')} с`;

export function stepList(target: string): Step[] {
  const s: Step[] = [
    { id: 'comp', label: 'Проверка вашего компьютера', state: 'pending' },
    { id: 'pop', label: 'Популярные сайты', state: 'pending' },
    { id: 'ru', label: 'Российские сайты', state: 'pending' }
  ];
  if (target) s.push({ id: 'dns', label: `Поиск адреса сайта ${target}`, state: 'pending' }, { id: 'conn', label: 'Соединение с сайтом', state: 'pending' });
  s.push({ id: 'probe', label: 'Сверка через независимый DNS', state: 'pending' });
  return s;
}

/** Что движок берёт «из мира». В тестах подменяется. */
export interface Deps {
  localChecks(): Promise<LocalFacts>;
  probeCaptive(): Promise<boolean | null>;
  probeHttps(host: string): Promise<ProbeResult>;
  dohResolve(host: string): Promise<DohResult>;
}
export const realDeps: Deps = { localChecks: realProbes.localChecks, probeCaptive: realProbes.probeCaptive, probeHttps: (h) => realProbes.probeHttps(h), dohResolve: (h) => realProbes.dohResolve(h) };

export async function runCheck(rawTarget: string, emit: (s: Step[]) => void, signal: AbortSignal, deps: Deps = realDeps): Promise<LiveResult> {
  const target = parseTarget(rawTarget);
  if (target === null) throw new Error('bad target');
  const steps = stepList(target);
  const started = new Map<string, number>();
  const set = (id: string, state: StepState) => {
    const s = steps.find((x) => x.id === id);
    if (s) {
      if (state === 'running') started.set(id, Date.now());
      if ((state === 'done' || state === 'failed') && started.has(id)) s.note = formatSeconds(Date.now() - (started.get(id) as number));
      s.state = state;
    }
    if (!signal.aborted) emit(steps.map((x) => ({ ...x })));
  };
  const check = () => { if (signal.aborted) throw Object.assign(new Error('aborted'), { name: 'AbortError' }); };
  emit(steps.map((x) => ({ ...x })));

  // 1. Компьютер
  set('comp', 'running');
  const [local, captive] = await Promise.all([deps.localChecks(), deps.probeCaptive()]);
  check();
  const compOk = local.hasNetwork && captive !== true;
  set('comp', compOk ? 'done' : 'failed');

  let pop: ProbeResult[] = []; let ru: ProbeResult[] = []; let tgt: ProbeResult | undefined; let doh: DohResult | undefined;
  if (!compOk) {
    for (const s of steps) if (s.state === 'pending') set(s.id, 'skipped');
  } else {
    set('pop', 'running'); pop = await Promise.all(POPULAR.map((h) => deps.probeHttps(h))); check();
    set('pop', pop.some((p) => p.ok) ? 'done' : 'failed');
    set('ru', 'running'); ru = await Promise.all(RUSSIAN.map((h) => deps.probeHttps(h))); check();
    set('ru', ru.some((p) => p.ok) ? 'done' : 'failed');
    if (target) {
      set('dns', 'running'); set('conn', 'pending');
      tgt = await deps.probeHttps(target); check();
      if (tgt.failStage === 'dns') { set('dns', 'failed'); set('conn', 'skipped'); }
      else { set('dns', 'done'); set('conn', 'running'); set('conn', tgt.ok ? 'done' : 'failed'); }
      if (!tgt.ok) { set('probe', 'running'); doh = await deps.dohResolve(target); check(); set('probe', doh.available ? 'done' : 'failed'); }
      else set('probe', 'skipped');
    } else set('probe', 'skipped');
  }

  const facts: Facts = { local, captive, pop, ru, target: tgt, doh, skewMs: clockSkewMs([...pop, ...ru, ...(tgt ? [tgt] : [])]) };
  const v = classify(facts);
  return { id: v.id, steps: steps.map(({ label, state, note }) => (note ? { label, state, note } : { label, state })), tech: v.tech, vpn: local.vpn, why: v.why };
}
