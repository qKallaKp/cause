import { describe, expect, it } from 'vitest';
import { initialState, reducer } from '../src/state/reducer';
import { isValidTarget, displayHost } from '../src/engine/validate';
import { MockEngine, stepsFor } from '../src/engine/engine';

describe('валидация адреса', () => {
  it.each(['', '  ', 'example.ru', 'https://example.ru/path', 'sub.site.com', '192.168.0.1', 'пример.рф'])('допустим: %j', (v) => expect(isValidTarget(v)).toBe(true));
  it.each(['qwerty', 'a b.ru', 'http://', '999.1.1.1', 'example.'])('недопустим: %j', (v) => expect(isValidTarget(v)).toBe(false));
  it('displayHost убирает схему и путь', () => expect(displayHost('https://example.ru/a/b')).toBe('example.ru'));
});

describe('переходы', () => {
  it('первый запуск: приветствие, «Начать» только после согласия', () => {
    let s = initialState(false);
    expect(s.screen).toBe('welcome');
    s = reducer(s, { type: 'start' }); expect(s.screen).toBe('welcome');
    s = reducer(s, { type: 'toggleConsent' });
    s = reducer(s, { type: 'start' }); expect(s.screen).toBe('main');
  });
  it('повторный запуск начинается с главного экрана', () => expect(initialState(true).screen).toBe('main'));
  it('неверный адрес даёт ошибку и остаётся на главном', () => {
    let s = reducer(initialState(true), { type: 'setTarget', value: 'qwerty' });
    s = reducer(s, { type: 'submit' });
    expect(s.error).toBe(true); expect(s.screen).toBe('main');
    s = reducer(s, { type: 'setTarget', value: 'a.ru' }); expect(s.error).toBe(false);
  });
  it('пустой адрес допустим → прогресс', () => expect(reducer(initialState(true), { type: 'submit' }).screen).toBe('progress'));
  it('отмена сразу ведёт на главный экран, без подтверждения', () => {
    let s = reducer(initialState(true), { type: 'submit' });
    s = reducer(s, { type: 'cancel' }); expect(s.screen).toBe('main');
  });
  it('результат → повтор, другой сайт, закрыть', () => {
    let s = reducer(reducer(initialState(true), { type: 'setTarget', value: 'a.ru' }), { type: 'submit' });
    s = reducer(s, { type: 'finish', outcomeId: '12' }); expect(s.screen).toBe('result');
    expect(reducer(s, { type: 'retry' }).screen).toBe('progress');
    const o = reducer(s, { type: 'otherSite' }); expect(o.screen).toBe('main'); expect(o.target).toBe('');
    expect(reducer(s, { type: 'close' }).screen).toBe('main');
  });
  it('исход из навигатора: «Закрыть» возвращает в навигатор', () => {
    let s = reducer(initialState(true), { type: 'openNavigator' });
    s = reducer(s, { type: 'openOutcome', outcomeId: '13' });
    expect(s.screen).toBe('result');
    expect(reducer(s, { type: 'close' }).screen).toBe('navigator');
  });
  it('finish вне экрана проверки игнорируется (после отмены)', () => {
    const s = reducer(initialState(true), { type: 'finish', outcomeId: '12' });
    expect(s.screen).toBe('main');
  });
});

describe('MockEngine', () => {
  it('адрес → 12, пусто → 21, шаги проходят до done', async () => {
    const e = new MockEngine(0);
    let last: ReturnType<typeof stepsFor> = [];
    expect((await e.run({ target: 'a.ru', onProgress: (s) => { last = s; } })).id).toBe('12');
    expect(last.every((x) => x.state === 'done')).toBe(true);
    expect(last.length).toBe(stepsFor('a.ru').length);
    expect((await e.run({ target: '', onProgress: () => {} })).id).toBe('21');
  });
  it('отмена прерывает проверку', async () => {
    const ac = new AbortController();
    const p = new MockEngine(50).run({ target: '', onProgress: () => {}, signal: ac.signal });
    ac.abort();
    await expect(p).rejects.toThrow();
  });
});
