import type { DohResult, LocalFacts, ProbeResult } from './probes';

export interface TechRow { param: string; value: string; error?: boolean }

export interface Facts {
  local: LocalFacts;
  /** true — страница входа в сеть перехватывает запросы; null — не удалось проверить */
  captive: boolean | null;
  pop: ProbeResult[];   // зарубежные популярные сайты
  ru: ProbeResult[];    // российские сайты
  /** Проверка конкретного сайта; нет — проверяем интернет целиком */
  target?: ProbeResult;
  /** Независимый DNS; только если сайт не открылся */
  doh?: DohResult;
  skewMs: number | null;
}

export interface Verdict { id: string; tech: TechRow[]; why: string }

const SKEW_LIMIT_MS = 5 * 60 * 1000;
const okCount = (r: ProbeResult[]) => r.filter((x) => x.ok).length;
const failed = (r: ProbeResult) => !r.ok;

const kindLabel: Record<string, string> = {
  nxdomain: 'адрес не найден', 'dns-timeout': 'нет ответа от DNS', reset: 'соединение сброшено',
  timeout: 'нет ответа (таймаут)', refused: 'соединение отклонено', unreachable: 'узел недоступен',
  cert: 'сертификат не принят', 'tls-reset': 'сброс при защищённом рукопожатии (TLS)',
  'tls-timeout': 'нет ответа при рукопожатии (TLS)', 'http-timeout': 'сайт не ответил на запрос',
  denied: 'доступ запрещён системой', other: 'ошибка'
};
const describe = (p: ProbeResult) => (p.ok ? `HTTP ${p.status}` : `${kindLabel[p.failKind ?? 'other']}${p.code ? ` (${p.code})` : ''}`);

function baselineRows(f: Facts): TechRow[] {
  const P = okCount(f.pop); const R = okCount(f.ru);
  return [
    { param: 'Сетевые адаптеры', value: f.local.adapters.join(', ') || 'нет активных', error: !f.local.hasNetwork },
    { param: 'Популярные сайты', value: `${P} из ${f.pop.length} открылись`, error: P < f.pop.length },
    { param: 'Российские сайты', value: `${R} из ${f.ru.length} открылись`, error: R < f.ru.length }
  ];
}

function targetRows(f: Facts): TechRow[] {
  const t = f.target;
  if (!t) return [];
  const rows: TechRow[] = [];
  if (t.ip) rows.push({ param: `Поиск адреса ${t.host}`, value: t.ip });
  else rows.push({ param: `Поиск адреса ${t.host}`, value: describe(t), error: true });
  if (t.failStage && t.failStage !== 'dns') rows.push({ param: t.failStage === 'tcp' ? 'TCP-соединение' : t.failStage === 'tls' ? 'Защищённое соединение (TLS)' : 'Ответ сайта', value: describe(t), error: true });
  if (t.ok) rows.push({ param: 'Ответ сайта', value: `HTTP ${t.status}`, error: (t.status ?? 0) >= 500 });
  rows.push({ param: 'Время', value: `${(t.ms / 1000).toFixed(1).replace('.', ',')} с` });
  if (f.doh) rows.push({ param: 'Независимый DNS', value: f.doh.available ? `${f.doh.status === 'NXDOMAIN' ? 'адрес не существует' : f.doh.ips.join(', ') || 'без ответа'} (${f.doh.via})` : 'недоступен', error: !f.doh.available });
  return rows;
}

export function classify(f: Facts): Verdict {
  const P = okCount(f.pop); const R = okCount(f.ru);
  const rows = [...baselineRows(f), ...targetRows(f)];
  if (f.skewMs !== null) rows.push({ param: 'Дата и время компьютера', value: Math.abs(f.skewMs) > SKEW_LIMIT_MS ? `расходятся с реальными на ${Math.round(Math.abs(f.skewMs) / 60000)} мин` : 'в порядке', error: Math.abs(f.skewMs) > SKEW_LIMIT_MS });
  if (f.local.proxy !== null) rows.push({ param: 'Прокси-сервер Windows', value: f.local.proxy ? 'включён' : 'не настроен' });
  const out = (id: string, why: string): Verdict => ({ id, tech: rows, why });

  if (!f.local.hasNetwork) return out('23', 'нет активных сетевых адаптеров');
  if (f.captive === true) return out('25', 'страница входа в сеть перехватывает запросы');

  const all = [...f.pop, ...f.ru, ...(f.target ? [f.target] : [])];
  if (all.length && all.every((p) => failed(p) && p.failKind === 'denied')) return out('20', 'система запретила сетевые запросы');

  const certFails = all.filter((p) => p.failKind === 'cert').length;
  if (f.skewMs !== null && Math.abs(f.skewMs) > SKEW_LIMIT_MS && certFails > 0) return out('24', 'время компьютера расходится с реальным, из-за этого не проходит проверка сертификатов');

  if (P === 0 && R === 0) return out('10', 'не открывается ни один сайт');
  if (P === 0 && R >= 2) return out('11', 'открываются только российские сайты');

  const t = f.target;
  if (!t) return P >= 4 && R >= 2 ? out('21', 'все ориентиры открываются') : out('17', 'часть ориентиров открывается, часть нет');

  // Конкретный сайт. Базовая связь должна быть в порядке, иначе вывод о сайте ненадёжен.
  if (P < 3 || R < 1) return out('17', 'связь нестабильна, вывод о сайте ненадёжен');

  if (t.ok) return (t.status ?? 0) >= 500 ? out('15', 'сайт отвечает ошибкой сервера') : out('22', 'сайт отвечает');
  if (t.failKind === 'cert') return out('14', 'сертификат сайта не принят');

  const doh = f.doh;
  if (t.failStage === 'dns') {
    if (!doh || !doh.available) return out('18', 'не удалось сверить адрес независимым DNS');
    if (doh.status === 'NXDOMAIN') return out('16', 'такого адреса не существует и по независимому DNS');
    return doh.ips.length ? out('12', 'системный DNS не находит адрес, а независимый находит') : out('18', 'независимый DNS не дал ответа');
  }
  if (t.failKind === 'tls-reset') return out('12', 'защищённое соединение сбрасывается при открытии');
  if (t.failKind === 'reset') return out('13', 'соединение с адресом сайта сбрасывается');
  if (t.failKind === 'refused') return out('16', 'сайт не принимает соединения');
  if (doh?.available && doh.ips.length && t.ip && !doh.ips.includes(t.ip) && (t.failStage === 'tcp' || t.failStage === 'tls')) {
    return out('12', 'системный DNS вернул другой адрес, чем независимый');
  }
  if (t.failKind === 'http-timeout') return out('19', 'сайт долго не отвечает');
  return out('18', 'сайт не отвечает, причину без внешнего сервера определить нельзя');
}
