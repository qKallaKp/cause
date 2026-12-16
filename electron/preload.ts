import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('causeWindow', {
  minimize: () => ipcRenderer.send('win:minimize'),
  toggleMaximize: () => ipcRenderer.send('win:toggle-maximize'),
  close: () => ipcRenderer.send('win:close'),
  openFeedback: () => ipcRenderer.send('app:open-feedback'),
  isMaximized: (): Promise<boolean> => ipcRenderer.invoke('win:is-maximized'),
  onMaximizedChange: (cb: (v: boolean) => void) => {
    const handler = (_: unknown, v: boolean) => cb(v);
    ipcRenderer.on('win:maximized', handler);
    return () => ipcRenderer.removeListener('win:maximized', handler);
  }
});

contextBridge.exposeInMainWorld('causeEngine', {
  run: (runId: string, target: string, onProgress: (steps: unknown[]) => void): Promise<unknown> => {
    const handler = (_: unknown, m: { runId: string; steps: unknown[] }) => { if (m.runId === runId) onProgress(m.steps); };
    ipcRenderer.on('engine:progress', handler);
    return ipcRenderer.invoke('engine:run', { runId, target }).finally(() => ipcRenderer.removeListener('engine:progress', handler));
  },
  cancel: (runId: string) => ipcRenderer.send('engine:cancel', runId)
});
