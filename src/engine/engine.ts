import type { StepInfo, StepState, TechRow } from '../data/types';

export interface RunStep { id: string; label: string; state: StepState; note?: string }

export interface RunOptions {
  /** Адрес сайта; пустая строка — проверка интернета целиком. */
  target: string;
  onProgress: (steps: RunStep[]) => void;
  signal?: AbortSignal;
}

/** Реальные данные проверки для «Подробностей». У имитации их нет. */
export interface LiveDetails { steps: StepInfo[]; tech: TechRow[]; vpn: boolean }
export interface RunResult { id: string; live?: LiveDetails }

export interface CheckEngine {
  run(opts: RunOptions): Promise<RunResult>;
}

export const stepsFor = (target: string): RunStep[] => {
  const base: RunStep[] = [
    { id: 'comp', label: 'Проверка вашего компьютера', state: 'pending' },
    { id: 'pop', label: 'Популярные сайты', state: 'pending' },
    { id: 'ru', label: 'Российские сайты', state: 'pending' }
  ];
  if (target) {
    base.push(
      { id: 'dns', label: `Поиск адреса сайта ${target}`, state: 'pending' },
      { id: 'conn', label: 'Соединение с сайтом', state: 'pending' }
    );
  }
  base.push({ id: 'probe', label: 'Проверка с внешнего сервера', state: 'pending' });
  return base;
};

const sleep = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    if (signal?.aborted) return reject(new DOMException('aborted', 'AbortError'));
    const t = setTimeout(resolve, ms);
    signal?.addEventListener('abort', () => { clearTimeout(t); reject(new DOMException('aborted', 'AbortError')); }, { once: true });
  });

/**
 * Этап 1: имитация проверок. Результат заготовлен:
 * адрес указан → «Сайт заблокирован» (12), пусто → «Интернет работает» (21).
 * На этапе 2 заменяется настоящим движком с теми же интерфейсами.
 */
export class MockEngine implements CheckEngine {
  constructor(private readonly stepMs = 650) {}

  async run({ target, onProgress, signal }: RunOptions): Promise<RunResult> {
    const steps = stepsFor(target);
    onProgress(steps.map((s) => ({ ...s })));
    for (let i = 0; i < steps.length; i++) {
      steps[i].state = 'running';
      onProgress(steps.map((s) => ({ ...s })));
      await sleep(this.stepMs, signal);
      steps[i].state = 'done';
      onProgress(steps.map((s) => ({ ...s })));
    }
    return { id: target ? '12' : '21' };
  }
}
