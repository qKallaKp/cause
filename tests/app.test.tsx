// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import App from '../src/App';
import { MockEngine } from '../src/engine/engine';
import { SCENARIOS } from '../src/data/scenarios';

beforeEach(() => localStorage.clear());
afterEach(cleanup);

describe('приложение: основной путь', () => {
  it('приветствие → главный → проверка → результат с «Подробностями»', async () => {
    render(<App engine={new MockEngine(0)} />);
    const start = screen.getByRole('button', { name: 'Начать' });
    expect((start as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(start);
    fireEvent.change(screen.getByLabelText(/Адрес сайта/), { target: { value: 'example.ru' } });
    fireEvent.click(screen.getByRole('button', { name: 'Почему не работает?' }));
    await waitFor(() => expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Сайт заблокирован'));
    expect(screen.getByText(SCENARIOS.find((x) => x.id === '12')!.owner)).toBeTruthy();
    expect(screen.queryByText('Технические данные')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Подробности/ }));
    expect(screen.getByText('Технические данные')).toBeTruthy();
    expect(localStorage.getItem('cause.consent.v1')).toBe('1');
  });
  it('неверный адрес показывает ошибку', () => {
    localStorage.setItem('cause.consent.v1', '1');
    render(<App engine={new MockEngine(0)} />);
    fireEvent.change(screen.getByLabelText(/Адрес сайта/), { target: { value: 'qwerty' } });
    fireEvent.click(screen.getByRole('button', { name: 'Почему не работает?' }));
    expect(screen.getByRole('alert').textContent).toContain('неверный адрес');
  });
  it('навигатор открывает все 16 исходов', () => {
    localStorage.setItem('cause.consent.v1', '1');
    render(<App engine={new MockEngine(0)} />);
    fireEvent.keyDown(window, { code: 'KeyN', ctrlKey: true, shiftKey: true });
    const labels = SCENARIOS.map((x) => x.navLabel);
    const list = () => labels.map((l) => screen.getByRole('button', { name: l }));
    expect(list()).toHaveLength(16);
    for (let i = 0; i < 16; i++) {
      fireEvent.click(list()[i]);
      expect(screen.queryByRole('heading', { name: 'Навигатор сценариев' })).toBeNull();
      expect(screen.getByRole('heading', { level: 1 }).textContent!.length).toBeGreaterThan(5);
      fireEvent.click(screen.getByRole('button', { name: 'К навигатору' }));
      expect(screen.getByRole('heading', { name: 'Навигатор сценариев' })).toBeTruthy();
    }
  });
});
