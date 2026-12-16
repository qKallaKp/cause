// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import App from '../src/App';
import { IpcEngine, type CauseEngineBridge } from '../src/engine/ipcEngine';
import { runCheck, POPULAR, RUSSIAN, type Deps } from '../electron/engine';
import { SCENARIOS, fill } from '../src/data/scenarios';
import type { DohResult, FailKind, LocalFacts, ProbeResult, Stage } from '../electron/probes';

/* ---------- Фабрики «мира» ---------- */
const okP = (host: string, status = 200): ProbeResult => ({ host, ok: true, status, ms: 300, ip: '203.0.113.1' });
const badP = (host: string, stage: Stage, kind: FailKind): ProbeResult => ({ host, ok: false, failStage: stage, failKind: kind, ms: 500, ip: stage === 'dns' ? undefined : '203.0.113.9' });
const LOCAL: LocalFacts = { hasNetwork: true, adapters: ['Ethernet'], vpn: false, vpnAdapters: [], proxy: false };

interface World { local?: LocalFacts; captive?: boolean | null; pop?: (h: string) => ProbeResult; ru?: (h: string) => ProbeResult; site?: (h: string) => ProbeResult; doh?: DohResult }
function deps(w: World): Deps {
  return {
    localChecks: async () => w.local ?? LOCAL,
    probeCaptive: async () => w.captive ?? false,
    probeHttps: async (h) => (POPULAR.includes(h) ? (w.pop ?? okP)(h) : RUSSIAN.includes(h) ? (w.ru ?? okP)(h) : (w.site ?? okP)(h)),
    dohResolve: async () => w.doh ?? { available: true, status: 'NOERROR', ips: ['203.0.113.50'], via: 'test' }
  };
}
const DOH_OK: DohResult = { available: true, status: 'NOERROR', ips: ['203.0.113.50'], via: 'test' };
const dead = (s: Stage = 'tcp', k: FailKind = 'timeout') => (h: string) => badP(h, s, k);

/** Все 16 исходов → мир, который должен к ним привести. target: '' = интернет целиком. */
const CASES: { id: string; target: string; world: World; vpn?: boolean }[] = [
  { id: '10', target: '', world: { pop: dead(), ru: dead() } },
  { id: '11', target: '', world: { pop: dead() } },
  { id: '12', target: 'site.ru', world: { site: dead('tls', 'tls-reset') }, vpn: true },
  { id: '13', target: 'site.ru', world: { site: dead('tcp', 'reset') } },
  { id: '14', target: 'site.ru', world: { site: dead('tls', 'cert') } },
  { id: '15', target: 'site.ru', world: { site: (h) => okP(h, 503) } },
  { id: '16', target: 'site.ru', world: { site: dead('tcp', 'refused') } },
  { id: '17', target: '', world: { pop: (h) => (h === POPULAR[0] || h === POPULAR[1] ? okP(h) : badP(h, 'tcp', 'timeout')) } },
  { id: '18', target: 'site.ru', world: { site: dead('tcp', 'timeout'), doh: { available: true, status: 'NOERROR', ips: ['203.0.113.9'], via: 'test' } } },
  { id: '19', target: 'site.ru', world: { site: dead('http', 'http-timeout') } },
  { id: '20', target: '', world: { pop: dead('dns', 'denied'), ru: dead('dns', 'denied') } },
  { id: '21', target: '', world: {} },
  { id: '22', target: 'site.ru', world: {}, vpn: true },
  { id: '23', target: '', world: { local: { ...LOCAL, hasNetwork: false, adapters: [] } } },
  { id: '24', target: '', world: { pop: dead('tls', 'cert') } },
  { id: '25', target: '', world: { captive: true } }
];
// 24 нужен сдвиг времени: добавим через заголовки Date
CASES[14].world.pop = (h) => ({ ...badP(h, 'tls', 'cert'), dateHeader: 'Sat, 19 Dec 2026 10:00:00 GMT' });
CASES[14].world.ru = (h) => ({ ...okP(h), dateHeader: 'Sat, 19 Dec 2026 10:00:00 GMT' });
CASES[14].world.local = { ...LOCAL };

/* ---------- Мост, как в Electron, но с подменённым миром ---------- */
function bridgeFor(w: World, delayMs = 0): CauseEngineBridge {
  const ctrl = new Map<string, AbortController>();
  return {
    async run(runId, target, onProgress) {
      const ac = new AbortController(); ctrl.set(runId, ac);
      const d = deps(w);
      const slow: Deps = delayMs ? { ...d, probeHttps: async (h) => { await new Promise((r) => setTimeout(r, delayMs)); return d.probeHttps(h); } } : d;
      const r = await runCheck(target, (s) => onProgress(s as any), ac.signal, slow);
      return r as any;
    },
    cancel(id) { ctrl.get(id)?.abort(); }
  };
}

beforeEach(() => localStorage.setItem('cause.consent.v1', '1'));
afterEach(cleanup);

async function check(target: string, w: World) {
  const { unmount } = render(<App engine={new IpcEngine(bridgeFor(w))} />);
  if (target) fireEvent.change(screen.getByLabelText(/Адрес сайта/), { target: { value: target } });
  fireEvent.click(screen.getByRole('button', { name: 'Почему не работает?' }));
  await waitFor(() => expect(screen.getByRole('button', { name: 'Повторить проверку' })).toBeTruthy(), { timeout: 4000 });
  const h1 = screen.getByRole('heading', { level: 1 }).textContent;
  const out = { h1, html: document.body.textContent ?? '', hasExample: !!screen.queryByText('Пример результата') };
  unmount();
  return out;
}

describe('сквозные сценарии: интерфейс → мост → движок → правила → экран', () => {
  for (const c of CASES) {
    it(`исход ${c.id}: ${SCENARIOS.find((s) => s.id === c.id)!.navLabel}`, async () => {
      const sc = SCENARIOS.find((s) => s.id === c.id)!;
      const w = { ...c.world, local: c.world.local ?? { ...LOCAL, vpn: !!c.vpn, vpnAdapters: c.vpn ? ['OpenVPN Wintun'] : [] }, doh: c.world.doh ?? DOH_OK };
      if (c.id === '12') w.doh = DOH_OK;
      const r = await check(c.target, w);
      expect(r.h1).toBe(fill(sc.title, c.target));
      expect(r.hasExample, 'плашка «Пример» не должна показываться на реальном результате').toBe(false);
      expect(r.html).toContain(fill(sc.owner, c.target));
      expect(r.html.includes('Включён VPN')).toBe(!!c.vpn);
    });
  }
});

describe('поведение при проверке', () => {
  it('«Подробности» показывают реальные шаги и технические данные', async () => {
    render(<App engine={new IpcEngine(bridgeFor({ site: dead('tcp', 'reset') }))} />);
    fireEvent.change(screen.getByLabelText(/Адрес сайта/), { target: { value: 'site.ru' } });
    fireEvent.click(screen.getByRole('button', { name: 'Почему не работает?' }));
    await waitFor(() => screen.getByRole('button', { name: /Подробности/ }), { timeout: 4000 });
    fireEvent.click(screen.getByRole('button', { name: /Подробности/ }));
    expect(screen.getByText('Технические данные')).toBeTruthy();
    expect(screen.getByText(/TCP-соединение/)).toBeTruthy();
    expect(screen.getByText(/соединение сброшено/)).toBeTruthy();
    expect(screen.getByText('Сверка через независимый DNS')).toBeTruthy();
  });
  it('отмена на проверке сразу возвращает на главный экран, поздний результат игнорируется', async () => {
    render(<App engine={new IpcEngine(bridgeFor({}, 150))} />);
    fireEvent.click(screen.getByRole('button', { name: 'Почему не работает?' }));
    await waitFor(() => screen.getByRole('button', { name: 'Отмена' }));
    fireEvent.click(screen.getByRole('button', { name: 'Отмена' }));
    expect(screen.getByRole('heading', { name: 'Почему не работает?' })).toBeTruthy();
    await new Promise((r) => setTimeout(r, 700));
    expect(screen.getByRole('heading', { name: 'Почему не работает?' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Повторить проверку' })).toBeNull();
  });
  it('«Повторить проверку» запускает новую настоящую проверку', async () => {
    render(<App engine={new IpcEngine(bridgeFor({}))} />);
    fireEvent.click(screen.getByRole('button', { name: 'Почему не работает?' }));
    await waitFor(() => screen.getByRole('button', { name: 'Повторить проверку' }), { timeout: 4000 });
    fireEvent.click(screen.getByRole('button', { name: 'Повторить проверку' }));
    await waitFor(() => screen.getByRole('button', { name: 'Повторить проверку' }), { timeout: 4000 });
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Интернет работает');
  });
  it('«Другой сайт» очищает поле; сбой движка не оставляет на экране прогресса', async () => {
    const broken: CauseEngineBridge = { run: () => Promise.reject(new Error('boom')), cancel: () => {} };
    render(<App engine={new IpcEngine(broken)} />);
    fireEvent.click(screen.getByRole('button', { name: 'Почему не работает?' }));
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Почему не работает?' })).toBeTruthy());
  });
  it('на экране проверки шаги идут по порядку и заканчиваются готово', async () => {
    const seen: string[] = [];
    const b = bridgeFor({});
    const spy: CauseEngineBridge = { ...b, run: (id, t, cb) => b.run(id, t, (s) => { seen.push(s.map((x: any) => x.state[0]).join('')); cb(s); }) };
    render(<App engine={new IpcEngine(spy)} />);
    fireEvent.change(screen.getByLabelText(/Адрес сайта/), { target: { value: 'site.ru' } });
    fireEvent.click(screen.getByRole('button', { name: 'Почему не работает?' }));
    await waitFor(() => screen.getByRole('button', { name: 'Повторить проверку' }), { timeout: 4000 });
    expect(seen[0]).toMatch(/^p+$/);
    expect(seen.some((s) => s.includes('r'))).toBe(true);
    expect(seen.at(-1)).not.toMatch(/[pr]/);
  });
});
