import { describe, expect, it } from 'vitest';
import { SCENARIOS, GROUPS, fill } from '../src/data/scenarios';
import { KIND_TONE } from '../src/data/types';

// Жаргон допустим только в «Технических данных» и названиях шагов подробностей.
const JARGON = /\b(DNS|TCP|TLS|HTTP|IP|SSL|RST|ping|proxy|прокси|файрвол|зонд)\b|сертификат/i;

describe('сценарии', () => {
  it('16 исходов с уникальными id', () => {
    expect(SCENARIOS).toHaveLength(16);
    expect(new Set(SCENARIOS.map((s) => s.id)).size).toBe(16);
  });
  it('все исходы входят ровно в одну группу навигатора', () => {
    const ids = GROUPS.flatMap((g) => g.ids).sort();
    expect(ids).toEqual(SCENARIOS.map((s) => s.id).sort());
  });
  it('у каждого исхода заполнены обязательные поля', () => {
    for (const s of SCENARIOS) {
      for (const f of ['title', 'owner', 'why', 'todo', 'navLabel'] as const) expect(s[f].length, `${s.id}.${f}`).toBeGreaterThan(5);
      expect(s.steps.length).toBeGreaterThan(2);
      expect(s.tech.length).toBeGreaterThan(1);
      expect(KIND_TONE[s.kind]).toBeTruthy();
    }
  });
  it('в верхнем уровне нет жаргона', () => {
    for (const s of SCENARIOS) for (const t of [s.title, s.owner, s.why, s.todo]) expect(t, `${s.id}: ${t}`).not.toMatch(JARGON);
  });
  it('нет призывов «сохранить результат» и обхода блокировок', () => {
    for (const s of SCENARIOS) for (const t of [s.why, s.todo]) { expect(t).not.toMatch(/сохран/i); expect(t).not.toMatch(/обойти|обход/i); }
  });
  it('строка «чья проблема» есть у каждого исхода', () => {
    for (const s of SCENARIOS) expect(s.owner).toMatch(/^(Не у вас|У вас|Возможно, у вас|В сети Wi-Fi|Пока неясно|Проблем не найдено|Причина между)/);
  });
  it('fill подставляет адрес', () => { expect(fill('Сайт {site}', 'a.ru')).toBe('Сайт a.ru'); });
});
