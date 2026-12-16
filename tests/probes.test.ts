// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import net from 'node:net';
import tls from 'node:tls';
import path from 'node:path';
import { clockSkewMs, probeHttps, readInterfaces } from '../electron/probes';
import { parseTarget } from '../electron/engine';

const fx = (n: string) => fs.readFileSync(path.join(__dirname, 'fixtures', n));
const key = fx('test-key.pem'); const cert = fx('test-cert.pem');

const servers: net.Server[] = [];
const listen = (s: net.Server) => new Promise<number>((r) => { servers.push(s); s.listen(0, '127.0.0.1', () => r((s.address() as net.AddressInfo).port)); });
afterAll(() => servers.forEach((s) => s.close()));

let okPort = 0; let e503Port = 0; let resetPort = 0; let hangPort = 0; let closedPort = 0;
beforeAll(async () => {
  const web = (status: number) => tls.createServer({ key, cert }, (s) => {
    s.once('data', () => s.end(`HTTP/1.1 ${status} X\r\nDate: ${new Date().toUTCString()}\r\nContent-Length: 0\r\n\r\n`));
    s.on('error', () => {});
  });
  okPort = await listen(web(200));
  e503Port = await listen(web(503));
  resetPort = await listen(net.createServer((s) => { s.on('error', () => {}); s.destroy(); }));
  hangPort = await listen(net.createServer((s) => { s.on('error', () => {}); /* молчит */ }));
  const tmp = net.createServer(); closedPort = await listen(tmp); await new Promise((r) => tmp.close(r));
});

describe('пробы на локальных серверах', () => {
  it('сайт открывается (самоподписанный сертификат разрешён явно)', async () => {
    const r = await probeHttps('localhost', { port: okPort, rejectUnauthorized: false, timeoutMs: 2000 });
    expect(r.ok).toBe(true); expect(r.status).toBe(200); expect(r.dateHeader).toBeTruthy();
  });
  it('ответ 503 фиксируется как ответ сайта', async () => {
    const r = await probeHttps('localhost', { port: e503Port, rejectUnauthorized: false, timeoutMs: 2000 });
    expect(r.ok).toBe(true); expect(r.status).toBe(503);
  });
  it('неизвестный сертификат → cert на этапе TLS', async () => {
    const r = await probeHttps('localhost', { port: okPort, timeoutMs: 2000 });
    expect(r.ok).toBe(false); expect(r.failStage).toBe('tls'); expect(r.failKind).toBe('cert');
  });
  it('сброс при TLS-рукопожатии → tls-reset', async () => {
    const r = await probeHttps('localhost', { port: resetPort, timeoutMs: 2000 });
    expect(r.failStage).toBe('tls'); expect(r.failKind).toBe('tls-reset');
  });
  it('молчащий сервер → tls-timeout', async () => {
    const r = await probeHttps('localhost', { port: hangPort, timeoutMs: 400 });
    expect(r.failStage).toBe('tls'); expect(r.failKind).toBe('tls-timeout');
  });
  it('закрытый порт → refused на этапе TCP', async () => {
    const r = await probeHttps('localhost', { port: closedPort, timeoutMs: 2000 });
    expect(r.failStage).toBe('tcp'); expect(r.failKind).toBe('refused');
  });
  it('несуществующее имя → этап DNS', async () => {
    const r = await probeHttps('no-such-host.invalid', { timeoutMs: 3000 });
    expect(r.failStage).toBe('dns');
  });
});

describe('вспомогательное', () => {
  it('расхождение времени по заголовку Date', () => {
    const now = Date.parse('2026-12-16T10:00:00Z');
    const r = { host: 'a', ok: true, ms: 1, dateHeader: 'Sat, 19 Dec 2026 10:00:00 GMT' };
    expect(clockSkewMs([r], now)).toBe(3 * 24 * 3600 * 1000);
    expect(clockSkewMs([], now)).toBeNull();
  });
  it('адаптеры: VPN определяется по имени, внутренние и 169.254 игнорируются', () => {
    const mk = (address: string, internal = false) => [{ address, family: 'IPv4', internal, netmask: '', mac: '', cidr: null }] as any;
    const r = readInterfaces({ Ethernet: mk('192.168.1.5'), 'OpenVPN Wintun': mk('10.8.0.2'), Loopback: mk('127.0.0.1', true), Auto: mk('169.254.3.3') });
    expect(r.adapters).toEqual(['Ethernet', 'OpenVPN Wintun']);
    expect(r.vpn).toBe(true);
    expect(readInterfaces({ Auto: mk('169.254.3.3') }).hasNetwork).toBe(false);
  });
  it('parseTarget: схема, путь, порт, кириллица, мусор', () => {
    expect(parseTarget('')).toBe('');
    expect(parseTarget('https://Example.RU:8080/a?b#c')).toBe('example.ru');
    expect(parseTarget('пример.рф')).toBe('xn--e1afmkfd.xn--p1ai');
    expect(parseTarget('a b.ru')).toBeNull();
    expect(parseTarget('../../etc')).toBeNull();
  });
});
