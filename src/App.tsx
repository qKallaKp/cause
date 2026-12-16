import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import { AppWindow } from './components/Window';
import { useKey } from './components/ui';
import { Main, Navigator, Progress, Result, Welcome } from './screens/screens';
import { initialState, reducer } from './state/reducer';
import { MockEngine, stepsFor, type CheckEngine, type RunStep } from './engine/engine';
import { displayHost, normalizeTarget } from './engine/validate';
import { IpcEngine } from './engine/ipcEngine';

const KEY = 'cause.consent.v1';
const read = (): boolean => { try { return localStorage.getItem(KEY) === '1'; } catch { return false; } };
const write = (v: boolean) => { try { v ? localStorage.setItem(KEY, '1') : localStorage.removeItem(KEY); } catch { /* ignore */ } };

export default function App({ engine }: { engine?: CheckEngine }) {
  const eng = useRef<CheckEngine>(engine ?? (window.causeEngine ? new IpcEngine(window.causeEngine) : new MockEngine())).current;
  const [s, d] = useReducer(reducer, read(), initialState);
  const [steps, setSteps] = useState<RunStep[]>([]);

  useEffect(() => { if (s.welcomed) write(true); }, [s.welcomed]);

  // Запуск проверки при входе на экран «progress»
  useEffect(() => {
    if (s.screen !== 'progress') return;
    const ac = new AbortController();
    const target = s.site || displayHost(normalizeTarget(s.target));
    setSteps(stepsFor(target));
    eng.run({ target, onProgress: setSteps, signal: ac.signal })
      .then((r) => d({ type: 'finish', outcomeId: r.id, live: r.live }))
      .catch(() => {
        // отмена или сбой движка: возвращаем на главный экран, чтобы не зависнуть на прогрессе
        if (!ac.signal.aborted) d({ type: 'cancel' });
      });
    return () => ac.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.screen]);

  useKey(useCallback((e: KeyboardEvent) => {
    if (e.ctrlKey && e.shiftKey && e.code === 'KeyN') { e.preventDefault(); d({ type: 'openNavigator' }); }
    if (e.ctrlKey && e.shiftKey && e.code === 'KeyR') { e.preventDefault(); write(false); d({ type: 'resetFirstRun' }); }
  }, []));

  return (
    <AppWindow screenKey={s.screen}>
      {s.screen === 'welcome' && <Welcome s={s} d={d} />}
      {s.screen === 'main' && <Main s={s} d={d} />}
      {s.screen === 'progress' && <Progress s={s} d={d} steps={steps} />}
      {s.screen === 'result' && <Result s={s} d={d} />}
      {s.screen === 'navigator' && <Navigator d={d} />}
    </AppWindow>
  );
}
