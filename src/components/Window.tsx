import { useEffect, useState, type ReactNode } from 'react';
import { Ticks } from './ui';
import { LogoMark } from './LogoMark';

declare global {
  interface Window {
    causeWindow?: {
      minimize(): void; toggleMaximize(): void; close(): void; openFeedback(): void;
      isMaximized(): Promise<boolean>;
      onMaximizedChange(cb: (v: boolean) => void): () => void;
    };
  }
}

export const ALPHA_NOTE = 'Продукт в ранней альфе: возможны ошибки';

export function TitleBar() {
  const [max, setMax] = useState(false);
  const w = window.causeWindow;
  useEffect(() => {
    if (!w) return;
    void w.isMaximized().then(setMax);
    return w.onMaximizedChange(setMax);
  }, [w]);
  return (
    <header className="titlebar" onDoubleClick={() => w?.toggleMaximize()}>
      <span className="titlebar-icon" aria-hidden="true"><LogoMark size={14} /></span>
      <span className="titlebar-name">Cause</span>
      <span className="titlebar-spacer" />
      <div className="winctl" onDoubleClick={(e) => e.stopPropagation()}>
        <button type="button" aria-label="Свернуть" onClick={() => w?.minimize()}>
          <svg width="10" height="10" viewBox="0 0 10 10"><path d="M0 5h10" stroke="currentColor" /></svg>
        </button>
        <button type="button" aria-label={max ? 'Восстановить' : 'Развернуть'} onClick={() => w?.toggleMaximize()}>
          {max
            ? <svg width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="currentColor"><path d="M2.5 2.5v-2h7v7h-2" /><rect x="0.5" y="2.5" width="7" height="7" /></svg>
            : <svg width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="currentColor"><rect x="0.5" y="0.5" width="9" height="9" /></svg>}
        </button>
        <button type="button" className="close" aria-label="Закрыть окно" onClick={() => w?.close()}>
          <svg width="10" height="10" viewBox="0 0 10 10"><path d="M0 0l10 10M10 0L0 10" stroke="currentColor" /></svg>
        </button>
      </div>
    </header>
  );
}

export function AppWindow({ children, footer, screenKey }: { children: ReactNode; footer?: string; screenKey?: string }) {
  return (
    <div className="window">
      <TitleBar />
      <main className="window-body">
        <div className="panel">
          <Ticks />
          <div className="panel-head t-mono"><span>Cause · диагностика сети</span><span>Windows · v0.1</span></div>
          <div className="panel-scroll"><div className="column" key={screenKey}>{children}</div></div>
          <div className="panel-foot t-mono">
            <span>{footer ?? ALPHA_NOTE}</span>
            <button type="button" className="foot-btn" onClick={() => window.causeWindow?.openFeedback()}>Сообщить об ошибке</button>
          </div>
        </div>
      </main>
    </div>
  );
}
