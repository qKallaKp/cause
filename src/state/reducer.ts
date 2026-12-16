import { isValidTarget, displayHost } from '../engine/validate';
import type { LiveDetails } from '../engine/engine';

export type Screen = 'welcome' | 'main' | 'progress' | 'result' | 'navigator';

export interface AppState {
  screen: Screen;
  consent: boolean;
  /** Согласие уже давали раньше (приветствие пропускается). */
  welcomed: boolean;
  target: string;        // что введено в поле
  site: string;          // адрес текущей проверки (без схемы)
  error: boolean;
  outcomeId: string | null;
  /** Реальные данные проверки; null — заготовленный пример. */
  live: LiveDetails | null;
  /** Исход открыт из навигатора сценариев. */
  fromNavigator: boolean;
}

export type Action =
  | { type: 'toggleConsent' }
  | { type: 'start' }
  | { type: 'setTarget'; value: string }
  | { type: 'submit' }
  | { type: 'cancel' }
  | { type: 'finish'; outcomeId: string; live?: LiveDetails }
  | { type: 'retry' }
  | { type: 'otherSite' }
  | { type: 'close' }
  | { type: 'openNavigator' }
  | { type: 'openOutcome'; outcomeId: string; site?: string }
  | { type: 'resetFirstRun' };

export const initialState = (welcomed: boolean): AppState => ({
  screen: welcomed ? 'main' : 'welcome',
  consent: welcomed,
  welcomed,
  target: '',
  site: '',
  error: false,
  outcomeId: null,
  live: null,
  fromNavigator: false
});

export function reducer(s: AppState, a: Action): AppState {
  switch (a.type) {
    case 'toggleConsent':
      return { ...s, consent: !s.consent };
    case 'start':
      return s.consent ? { ...s, screen: 'main', welcomed: true } : s;
    case 'setTarget':
      return { ...s, target: a.value, error: false };
    case 'submit': {
      if (!isValidTarget(s.target)) return { ...s, error: true };
      return { ...s, screen: 'progress', site: displayHost(s.target), error: false, fromNavigator: false, outcomeId: null, live: null };
    }
    case 'cancel':
      return s.screen === 'progress' ? { ...s, screen: 'main', outcomeId: null } : s;
    case 'finish':
      return s.screen === 'progress' ? { ...s, screen: 'result', outcomeId: a.outcomeId, live: a.live ?? null } : s;
    case 'retry':
      return { ...s, screen: 'progress', outcomeId: null, live: null, fromNavigator: false };
    case 'otherSite':
      return { ...s, screen: 'main', target: '', site: '', error: false, outcomeId: null };
    case 'close':
      return { ...s, screen: s.fromNavigator ? 'navigator' : 'main', outcomeId: null };
    case 'openNavigator':
      return { ...s, screen: 'navigator' };
    case 'openOutcome':
      return { ...s, screen: 'result', outcomeId: a.outcomeId, live: null, site: a.site ?? (s.site || 'example.ru'), fromNavigator: true };
    case 'resetFirstRun':
      return initialState(false);
  }
}
