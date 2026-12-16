// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { classify, type Facts } from '../electron/rules';
import type { FailKind, ProbeResult, Stage } from '../electron/probes';

const ok = (host: string, status = 200): ProbeResult => ({ host, ok: true, status, ms: 300, ip: '203.0.113.1' });
const bad = (host: string, stage: Stage, kind: FailKind, extra: Partial<ProbeResult> = {}): ProbeResult =>
  ({ host, ok: false, failStage: stage, failKind: kind, ms: 500, ip: stage === 'dns' ? undefined : '203.0.113.9', ...extra });

const POP = ['a', 'b', 'c', 'd', 'e'];
const RU = ['x', 'y', 'z'];
const base = (over: Partial<Facts> = {}): Facts => ({
  local: { hasNetwork: true, adapters: ['Ethernet'], vpn: false, vpnAdapters: [], proxy: false },
  captive: false,
  pop: POP.map((h) => ok(h)),
  ru: RU.map((h) => ok(h)),
  skewMs: 1000,
  ...over
});
const id = (f: Facts) => classify(f).id;

describe('правила вердикта', () => {
  it('нет сети → 23', () => expect(id(base({ local: { hasNetwork: false, adapters: [], vpn: false, vpnAdapters: [], proxy: null } }))).toBe('23'));
  it('страница входа Wi-Fi → 25', () => expect(id(base({ captive: true }))).toBe('25'));
  it('система запретила запросы → 20', () => {
    const d = (h: string) => bad(h, 'dns', 'denied');
    expect(id(base({ pop: POP.map(d), ru: RU.map(d) }))).toBe('20');
  });
  it('время расходится и сертификаты не проходят → 24', () => {
    const c = (h: string) => bad(h, 'tls', 'cert');
    expect(id(base({ pop: POP.map(c), ru: RU.map((h) => ok(h)), skewMs: 3 * 24 * 3600 * 1000 }))).toBe('24');
  });
  it('ничего не открывается → 10', () => expect(id(base({ pop: POP.map((h) => bad(h, 'tcp', 'timeout')), ru: RU.map((h) => bad(h, 'tcp', 'timeout')) }))).toBe('10'));
  it('открываются только российские → 11', () => expect(id(base({ pop: POP.map((h) => bad(h, 'tcp', 'timeout')) }))).toBe('11'));
  it('без адреса, всё открывается → 21', () => expect(id(base())).toBe('21'));
  it('без адреса, часть не открывается → 17', () => expect(id(base({ pop: [ok('a'), ok('b'), bad('c', 'tcp', 'timeout'), bad('d', 'tcp', 'timeout'), bad('e', 'tcp', 'timeout')] }))).toBe('17'));
  it('сайт открывается → 22', () => expect(id(base({ target: ok('t.ru') }))).toBe('22'));
  it('сайт отвечает 503 → 15', () => expect(id(base({ target: ok('t.ru', 503) }))).toBe('15'));
  it('сертификат сайта не принят, время в порядке → 14', () => expect(id(base({ target: bad('t.ru', 'tls', 'cert') }))).toBe('14'));
  it('системный DNS не находит, независимый находит → 12', () => expect(id(base({ target: bad('t.ru', 'dns', 'nxdomain'), doh: { available: true, status: 'NOERROR', ips: ['203.0.113.5'], via: 'x' } }))).toBe('12'));
  it('адреса не существует нигде → 16', () => expect(id(base({ target: bad('t.ru', 'dns', 'nxdomain'), doh: { available: true, status: 'NXDOMAIN', ips: [], via: 'x' } }))).toBe('16'));
  it('DNS не находит, а сверить нечем → 18', () => expect(id(base({ target: bad('t.ru', 'dns', 'nxdomain'), doh: { available: false, ips: [] } }))).toBe('18'));
  it('сброс при TLS → 12', () => expect(id(base({ target: bad('t.ru', 'tls', 'tls-reset') }))).toBe('12'));
  it('сброс TCP → 13', () => expect(id(base({ target: bad('t.ru', 'tcp', 'reset') }))).toBe('13'));
  it('соединение отклонено → 16', () => expect(id(base({ target: bad('t.ru', 'tcp', 'refused') }))).toBe('16'));
  it('подмена адреса (DNS вернул другой IP) → 12', () => expect(id(base({ target: bad('t.ru', 'tcp', 'timeout'), doh: { available: true, status: 'NOERROR', ips: ['198.51.100.7'], via: 'x' } }))).toBe('12'));
  it('таймаут без сверки → 18', () => expect(id(base({ target: bad('t.ru', 'tcp', 'timeout') }))).toBe('18'));
  it('сайт долго не отвечает → 19', () => expect(id(base({ target: bad('t.ru', 'http', 'http-timeout') }))).toBe('19'));
  it('связь нестабильна → 17', () => expect(id(base({ pop: [ok('a'), bad('b', 'tcp', 'timeout'), bad('c', 'tcp', 'timeout'), bad('d', 'tcp', 'timeout'), bad('e', 'tcp', 'timeout')], target: bad('t.ru', 'tcp', 'reset') }))).toBe('17'));
  it('в технических данных есть строки и ошибки подсвечены', () => {
    const v = classify(base({ target: bad('t.ru', 'tcp', 'reset') }));
    expect(v.tech.length).toBeGreaterThan(3);
    expect(v.tech.some((r) => r.error)).toBe(true);
  });
  it('все возможные id — существующие исходы', async () => {
    const { SCENARIOS } = await import('../src/data/scenarios');
    const ids = new Set(SCENARIOS.map((s) => s.id));
    for (const x of ['10','11','12','13','14','15','16','17','18','19','20','21','22','23','24','25']) expect(ids.has(x)).toBe(true);
  });
});
