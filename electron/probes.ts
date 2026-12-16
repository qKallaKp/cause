import dns from 'node:dns';
import http from 'node:http';
import https from 'node:https';
import net from 'node:net';
import os from 'node:os';
import tls from 'node:tls';
import { execFile } from 'node:child_process';

export type Stage = 'dns' | 'tcp' | 'tls' | 'http';
export type FailKind =
  | 'nxdomain' | 'dns-timeout' | 'reset' | 'timeout' | 'refused' | 'unreachable'
  | 'cert' | 'tls-reset' | 'tls-timeout' | 'http-timeout' | 'denied' | 'other';

export interface ProbeResult {
  host: string;
  ok: boolean;
  failStage?: Stage;
  failKind?: FailKind;
  code?: string;
  status?: number;
  ip?: string;
  ms: number;
  dateHeader?: string;
}

export interface ProbeOpts { port?: number; timeoutMs?: number; path?: string; rejectUnauthorized?: boolean }

const CERT_CODES = /^(CERT_|UNABLE_TO_|DEPTH_ZERO|SELF_SIGNED|ERR_TLS_CERT|HOSTNAME_MISMATCH|ERR_TLS_|ERR_SSL_(?!.*EOF))/;

function netKind(code: string | undefined): FailKind {
  switch (code) {
    case 'ECONNRESET': return 'reset';
    case 'ECONNREFUSED': return 'refused';
    case 'ETIMEDOUT': case 'ETIMEOUT': return 'timeout';
    case 'EHOSTUNREACH': case 'ENETUNREACH': case 'ENETDOWN': return 'unreachable';
    case 'EACCES': case 'EPERM': return 'denied';
    default: return 'other';
  }
}

const withTimeout = <T>(p: Promise<T>, ms: number, code: string): Promise<T> =>
  new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(Object.assign(new Error(code), { code })), ms);
    p.then((v) => { clearTimeout(t); resolve(v); }, (e) => { clearTimeout(t); reject(e); });
  });

/** Полная цепочка: DNS → TCP → TLS (с проверкой сертификата) → HTTP-запрос. */
export async function probeHttps(host: string, opts: ProbeOpts = {}): Promise<ProbeResult> {
  const { port = 443, timeoutMs = 6000, path = '/', rejectUnauthorized = true } = opts;
  const t0 = Date.now();
  const res: ProbeResult = { host, ok: false, ms: 0 };
  const done = (r: Partial<ProbeResult>): ProbeResult => ({ ...res, ...r, ms: Date.now() - t0 });

  // 1. DNS
  let ip = host;
  if (!net.isIP(host)) {
    try {
      const a = await withTimeout(dns.promises.lookup(host, { family: 4 }), timeoutMs, 'DNS_TIMEOUT');
      ip = a.address;
    } catch (e) {
      const code = (e as NodeJS.ErrnoException).code;
      const kind: FailKind = code === 'ENOTFOUND' || code === 'ENODATA' ? 'nxdomain' : code === 'EACCES' || code === 'EPERM' ? 'denied' : 'dns-timeout';
      return done({ failStage: 'dns', failKind: kind, code });
    }
  }
  res.ip = ip;

  // 2. TCP
  let sock: net.Socket;
  try {
    sock = await withTimeout(new Promise<net.Socket>((resolve, reject) => {
      const s = net.connect({ host: ip, port });
      s.once('connect', () => resolve(s));
      s.once('error', (err) => { s.destroy(); reject(err); });
    }), timeoutMs, 'ETIMEDOUT');
  } catch (e) {
    const code = (e as NodeJS.ErrnoException).code;
    return done({ failStage: 'tcp', failKind: netKind(code), code });
  }

  // 3. TLS
  let secure: tls.TLSSocket;
  try {
    secure = await withTimeout(new Promise<tls.TLSSocket>((resolve, reject) => {
      const s = tls.connect({ socket: sock, servername: net.isIP(host) ? undefined : host, rejectUnauthorized });
      s.once('secureConnect', () => resolve(s));
      s.once('error', (err) => { s.destroy(); reject(err); });
    }), timeoutMs, 'TLS_TIMEOUT');
  } catch (e) {
    sock.destroy();
    const code = (e as NodeJS.ErrnoException).code ?? '';
    if (code === 'TLS_TIMEOUT') return done({ failStage: 'tls', failKind: 'tls-timeout', code });
    if (CERT_CODES.test(code)) return done({ failStage: 'tls', failKind: 'cert', code });
    if (code === 'ECONNRESET' || code === 'EPIPE') return done({ failStage: 'tls', failKind: 'tls-reset', code });
    return done({ failStage: 'tls', failKind: netKind(code), code });
  }

  // 4. HTTP
  try {
    const head = await withTimeout(new Promise<string>((resolve, reject) => {
      let buf = '';
      secure.on('data', (d) => {
        buf += d.toString('latin1');
        if (buf.includes('\r\n\r\n') || buf.length > 16384) resolve(buf);
      });
      secure.once('error', reject);
      secure.once('end', () => resolve(buf));
      secure.write(`GET ${path} HTTP/1.1\r\nHost: ${host}\r\nUser-Agent: Cause/0.1\r\nAccept: */*\r\nConnection: close\r\n\r\n`);
    }), timeoutMs, 'HTTP_TIMEOUT');
    secure.destroy();
    const m = /^HTTP\/\d(?:\.\d)?\s+(\d{3})/.exec(head);
    if (!m) return done({ failStage: 'http', failKind: 'other', code: 'BAD_RESPONSE' });
    const date = /^date:\s*(.+)$/im.exec(head)?.[1]?.trim();
    return done({ ok: true, status: Number(m[1]), dateHeader: date });
  } catch (e) {
    secure.destroy();
    const code = (e as NodeJS.ErrnoException).code ?? '';
    return done({ failStage: 'http', failKind: code === 'HTTP_TIMEOUT' ? 'http-timeout' : netKind(code), code });
  }
}

/* ---------- Независимый DNS (DNS-over-HTTPS) ---------- */
export interface DohResult { available: boolean; status?: 'NOERROR' | 'NXDOMAIN' | 'OTHER'; ips: string[]; via?: string }

function getJson(url: string, timeoutMs: number): Promise<any> {
  return withTimeout(new Promise((resolve, reject) => {
    const req = https.get(url, { headers: { accept: 'application/dns-json', 'user-agent': 'Cause/0.1' } }, (r) => {
      let body = '';
      r.setEncoding('utf8');
      r.on('data', (c) => { body += c; if (body.length > 65536) req.destroy(); });
      r.on('end', () => { try { resolve(JSON.parse(body)); } catch (e) { reject(e); } });
    });
    req.on('error', reject);
  }), timeoutMs, 'DOH_TIMEOUT');
}

export async function dohResolve(host: string, timeoutMs = 5000): Promise<DohResult> {
  const servers = [
    `https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(host)}&type=A`,
    `https://dns.google/resolve?name=${encodeURIComponent(host)}&type=A`
  ];
  for (const url of servers) {
    try {
      const j = await getJson(url, timeoutMs);
      const ips = ((j.Answer ?? []) as { type: number; data: string }[]).filter((a) => a.type === 1).map((a) => a.data);
      return { available: true, status: j.Status === 0 ? 'NOERROR' : j.Status === 3 ? 'NXDOMAIN' : 'OTHER', ips, via: new URL(url).hostname };
    } catch { /* пробуем следующий */ }
  }
  return { available: false, ips: [] };
}

/* ---------- Локальные проверки Windows ---------- */
export interface LocalFacts { hasNetwork: boolean; adapters: string[]; vpn: boolean; vpnAdapters: string[]; proxy: boolean | null }

const VPN_NAME = /(tun|tap|wg|wireguard|vpn|ppp|nord|proton|wintun|tailscale|zerotier|happ|openvpn)/i;

export function readInterfaces(ifs = os.networkInterfaces()): Pick<LocalFacts, 'hasNetwork' | 'adapters' | 'vpn' | 'vpnAdapters'> {
  const adapters: string[] = [];
  const vpnAdapters: string[] = [];
  for (const [name, list] of Object.entries(ifs)) {
    const up = (list ?? []).some((a) => !a.internal && a.family === 'IPv4' && !a.address.startsWith('169.254.'));
    if (!up) continue;
    adapters.push(name);
    if (VPN_NAME.test(name)) vpnAdapters.push(name);
  }
  const physical = adapters.filter((n) => !VPN_NAME.test(n));
  return { hasNetwork: physical.length > 0 || adapters.length > 0, adapters, vpn: vpnAdapters.length > 0, vpnAdapters };
}

function readProxy(): Promise<boolean | null> {
  if (process.platform !== 'win32') return Promise.resolve(null);
  return new Promise((resolve) => {
    execFile('reg', ['query', 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Internet Settings', '/v', 'ProxyEnable'], { timeout: 3000, windowsHide: true }, (err, out) => {
      if (err) return resolve(null);
      resolve(/ProxyEnable\s+REG_DWORD\s+0x1\b/i.test(out));
    });
  });
}

export async function localChecks(): Promise<LocalFacts> {
  return { ...readInterfaces(), proxy: await readProxy() };
}

/** Страница входа в Wi-Fi: Windows сам проверяет интернет по этому адресу. */
export function probeCaptive(timeoutMs = 5000): Promise<boolean | null> {
  return withTimeout(new Promise<boolean | null>((resolve) => {
    const req = http.get('http://www.msftconnecttest.com/connecttest.txt', { headers: { 'user-agent': 'Microsoft NCSI' } }, (r) => {
      let body = '';
      r.setEncoding('utf8');
      r.on('data', (c) => { body += c; if (body.length > 4096) req.destroy(); });
      r.on('end', () => resolve(!(r.statusCode === 200 && body.trim() === 'Microsoft Connect Test')));
    });
    req.on('error', () => resolve(null));
  }), timeoutMs, 'CAPTIVE_TIMEOUT').catch(() => null);
}

/** Расхождение системного времени с временем серверов (мс), по заголовку Date. */
export function clockSkewMs(results: ProbeResult[], now = Date.now()): number | null {
  const diffs = results.filter((r) => r.dateHeader).map((r) => Date.parse(r.dateHeader!) - now).filter((d) => !Number.isNaN(d));
  if (!diffs.length) return null;
  diffs.sort((a, b) => a - b);
  return diffs[Math.floor(diffs.length / 2)];
}
