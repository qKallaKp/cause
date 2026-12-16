// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { AppWindow, ALPHA_NOTE } from '../src/components/Window';

afterEach(() => {
  cleanup();
  delete (window as any).causeWindow;
});

describe('подвал окна: альфа и багрепорт', () => {
  it('показывает пометку об ранней альфе и не показывает старую строку', () => {
    render(<AppWindow>x</AppWindow>);
    expect(screen.getByText(ALPHA_NOTE)).toBeTruthy();
    expect(screen.queryByText(/Только диагностика/)).toBeNull();
  });

  it('кнопка «Сообщить об ошибке» вызывает openFeedback', () => {
    const openFeedback = vi.fn();
    (window as any).causeWindow = {
      minimize: vi.fn(), toggleMaximize: vi.fn(), close: vi.fn(), openFeedback,
      isMaximized: async () => false, onMaximizedChange: () => () => {},
    };
    render(<AppWindow>x</AppWindow>);
    fireEvent.click(screen.getByRole('button', { name: 'Сообщить об ошибке' }));
    expect(openFeedback).toHaveBeenCalledTimes(1);
  });

  it('вне Electron кнопка не падает', () => {
    render(<AppWindow>x</AppWindow>);
    expect(() => fireEvent.click(screen.getByRole('button', { name: 'Сообщить об ошибке' }))).not.toThrow();
  });
});
