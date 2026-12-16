import type { CheckEngine, RunOptions, RunResult, RunStep, LiveDetails } from './engine';

export interface CauseEngineBridge {
  run(runId: string, target: string, onProgress: (steps: RunStep[]) => void): Promise<{ id: string; steps: LiveDetails['steps']; tech: LiveDetails['tech']; vpn: boolean }>;
  cancel(runId: string): void;
}

declare global { interface Window { causeEngine?: CauseEngineBridge } }

/** Настоящие проверки: выполняются в основном процессе Electron. */
export class IpcEngine implements CheckEngine {
  constructor(private readonly bridge: CauseEngineBridge) {}

  run({ target, onProgress, signal }: RunOptions): Promise<RunResult> {
    const runId = crypto.randomUUID();
    return new Promise<RunResult>((resolve, reject) => {
      const abort = () => { this.bridge.cancel(runId); reject(new DOMException('aborted', 'AbortError')); };
      if (signal?.aborted) return abort();
      signal?.addEventListener('abort', abort, { once: true });
      this.bridge.run(runId, target, (steps) => { if (!signal?.aborted) onProgress(steps); })
        .then((r) => { if (!signal?.aborted) resolve({ id: r.id, live: { steps: r.steps, tech: r.tech, vpn: r.vpn } }); })
        .catch((e) => { if (!signal?.aborted) reject(e); });
    });
  }
}
