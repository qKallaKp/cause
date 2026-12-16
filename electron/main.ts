import { app, BrowserWindow, ipcMain, shell } from 'electron';
import path from 'node:path';
import { runCheck, parseTarget } from './engine';
import { FEEDBACK_URL } from './config';

const DEV_URL = process.env.VITE_DEV_SERVER_URL;
let win: BrowserWindow | null = null;

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (win) {
      if (win.isMinimized()) win.restore();
      win.focus();
    }
  });

  function createWindow(): void {
    win = new BrowserWindow({
      width: 920,
      height: 840,
      minWidth: 600,
      minHeight: 560,
      frame: false,
      backgroundColor: '#0E1013',
      title: 'Cause',
      show: false,
      webPreferences: {
        preload: path.join(__dirname, 'preload.js'),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true
      }
    });

    win.once('ready-to-show', () => win?.show());
    win.webContents.setWindowOpenHandler(({ url }) => {
      if (/^https?:\/\//.test(url)) void shell.openExternal(url);
      return { action: 'deny' };
    });
    win.webContents.on('will-navigate', (e, url) => {
      if (DEV_URL ? !url.startsWith(DEV_URL) : !url.startsWith('file://')) e.preventDefault();
    });

    const send = () => win?.webContents.send('win:maximized', win.isMaximized());
    win.on('maximize', send);
    win.on('unmaximize', send);

    if (DEV_URL) void win.loadURL(DEV_URL);
    else void win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));

    win.on('closed', () => { win = null; });
  }

  ipcMain.on('win:minimize', () => win?.minimize());
  ipcMain.on('win:toggle-maximize', () => {
    if (!win) return;
    if (win.isMaximized()) win.unmaximize(); else win.maximize();
  });
  ipcMain.on('win:close', () => win?.close());
  ipcMain.on('app:open-feedback', () => { void shell.openExternal(FEEDBACK_URL); });
  ipcMain.handle('win:is-maximized', () => win?.isMaximized() ?? false);

  const runs = new Map<string, AbortController>();
  ipcMain.handle('engine:run', async (e, req: { runId: string; target: string }) => {
    if (typeof req?.runId !== 'string' || parseTarget(req.target) === null) throw new Error('bad request');
    const ac = new AbortController();
    runs.set(req.runId, ac);
    try {
      return await runCheck(req.target, (steps) => { if (!e.sender.isDestroyed()) e.sender.send('engine:progress', { runId: req.runId, steps }); }, ac.signal);
    } finally { runs.delete(req.runId); }
  });
  ipcMain.on('engine:cancel', (_e, runId: string) => runs.get(runId)?.abort());

  app.whenReady().then(createWindow);
  app.on('window-all-closed', () => app.quit());
}
