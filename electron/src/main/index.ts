import {
  decideTerminalStop,
  decideWindowClose,
  needsRestore,
  readCloseToTray,
  saveCloseToTray,
  WindowUse,
} from './close-behavior';
import { createTrayIcon } from './tray-icon';
import { MAC_TRAFFIC_LIGHTS } from '../shared/utils/windowChrome';
import { installWatchFolders } from './watch-folders';
import type {
  NimiElectronLocalAppTunnelProxy,
  RegisteredNimiElectronAppBridge,
} from '@nimiplatform/kit/shell/electron/main';
import {
  VOICESTUDIO_TUNNEL_ROUTES,
  createTunnelAuthForwarder,
  type TunnelAuthForwarder,
} from './tunnel-bridge';
import { installNativeCapture } from './native-capture';
import { isTrustedRenderer } from './trusted-renderer';
import { dirname, join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { app, BrowserWindow, ipcMain, Menu, nativeImage, session, shell, Tray } from 'electron';
import { configureNimiElectronAppHostProfile } from '@nimiplatform/kit/shell/electron/host-profile';
import { electronApp, is, optimizer } from '@electron-toolkit/utils';
import { BackendSupervisor, backendRoot } from './business-backend';
import { NimiJobs } from './nimi-jobs';
import { DiagnosticReports } from './diagnostics';
import {
  DiagnosticStatusObserver,
  installDiagnosticProcessCapture,
  captureProcessGone,
} from './diagnostics-capture';
import { registerDiagnosticIpc } from './diagnostics-ipc';
import { runDiagnosticOperation } from './diagnostic-operation';
import { assertTrustedMainFrame, registerIpc, wireWindowMaximizeEvents } from './ipc';
import { electronProxyPort, startDevBackendProxy } from './dev-backend-proxy';
import { installRendererPermissions } from './media-permissions';
import { installBlankWindowGuard } from './blank-window-guard';
import { shouldOpenDevTools } from './devtools-policy';
import {
  installMainProcessErrorHandlers,
  MainErrorJournal,
  observeMainProcessTask,
} from './main-error-journal';
import { activateLiveWindow, isLiveWindow, sendToLiveWindow } from './window-safety';
import { installAppIdentity, installMacApplicationMenu } from './app-identity';
import { APP_ID, PRODUCT_NAME } from '../../../config/app-config.mjs';
import { restoreSecurityScopedDirectories } from './security-scoped-files';
import { homedir } from 'node:os';
import {
  addTerminalCommandToPath,
  setUpTerminalCommand,
  terminalCommandStatus,
  type TerminalCommandOptions,
} from './terminal-command';
import {
  clearDiscovery,
  IdleShutdown,
  idleShutdownMs,
  parseLaunchIntent,
  relaunchArguments,
  writeDiscovery,
  type BackendActivity,
  type LaunchIntent,
} from './headless';
import { devInstanceFile, recordDevInstance, waitForPreviousDevInstance } from './dev-lock-handoff';

try {
  configureNimiElectronAppHostProfile(app);
} catch (error) {
  process.stderr.write(`[nimi-app-host-profile] ${error instanceof Error ? error.message : String(error)}\n`);
  app.exit(78);
  throw error;
}
const { registerNimiHost, readDevelopmentRendererUrl } = await import('./nimi-host');
const { APP_ORIGIN, installAppProtocol, registerAppScheme } = await import('./protocol');

// Packaged GUI launches can inherit a short-lived terminal pipe. When that
// launcher exits, diagnostic console writes emit EPIPE asynchronously and can
// otherwise take down the healthy Electron main process. In-app log rings keep
// the same backend events, so a closed stdout/stderr sink is safe to ignore.
process.stdout?.on('error', () => {});
process.stderr?.on('error', () => {});

const here = dirname(fileURLToPath(import.meta.url));
const nativeAppIconPath = join(here, '..', 'assets', 'native', process.platform === 'win32' ? 'windows.ico' : process.platform === 'darwin' ? 'macos.png' : 'app.png');
const PRELOAD_PATH = join(here, 'preload.cjs');
const RENDERER_DIR = join(here, '../dist');
const supervisedRenderer = readDevelopmentRendererUrl();
if (supervisedRenderer) Object.assign(process.env, { ELECTRON_RENDERER_URL: supervisedRenderer });

// Neutral startup surface; transparent caption controls follow the CSS title bar.
const BACKGROUND = '#0a0a0a';
const OVERLAY = { color: '#00000000', symbolColor: '#737373', height: 52 };

installAppIdentity(app);
registerAppScheme();

const mainErrors = new MainErrorJournal(
  join(app.getPath('userData'), 'main-process-errors.json'),
  __APP_VERSION__,
);
installMainProcessErrorHandlers(mainErrors);

let mainWindow: BrowserWindow | null = null;
let closeWatch: (() => void) | null = null;
let supervisor: BackendSupervisor | null = null;
let nimiBridge: RegisteredNimiElectronAppBridge | null = null;
let tunnelForwarder: TunnelAuthForwarder | null = null;
let tunnelProxy: NimiElectronLocalAppTunnelProxy | null = null;
let tunnelGeneration = 0;
let quitting = false;
// Set when the OS ends the session (Windows log off or shutdown).
let sessionEnding = false;
// Settings → General → keep running in the system tray when the window is closed.
let closeToTray = readCloseToTray(app.getPath('userData'));
let tray: Tray | null = null;
// Hidden-to-tray state and pending closes; see WindowUse.
const windowUse = new WindowUse();
let closeCapture: (() => void) | null = null;
let closeDevProxy: (() => Promise<void>) | null = null;
let closeDirectoryScopes: (() => void) | null = null;
let quitPreparation: Promise<void> | null = null;
let diagnostics: DiagnosticReports | null = null;

// A terminal command starts the app without a window (`--voicestudio-background`); the
// window then opens on demand in this same process (see ./headless.ts).
const launchIntent = parseLaunchIntent(process.argv);
const headlessOwner = launchIntent.headless && !launchIntent.checkUpdates;
let idleShutdown: IdleShutdown | null = null;
let relaunchIntent: LaunchIntent | null = null;
let checkForUpdates: (() => void) | null = null;
let publishedDiscovery = '';
const DISCOVERY_DIR = app.getPath('userData');
// Records that first-launch terminal setup ran (see setUpTerminalCommand).
const TERMINAL_COMMAND_STATE = 'terminal-command.json';

const PERSISTENCE_FLUSH_REQUEST = 'app:flush-persistence';
const PERSISTENCE_FLUSHED = 'app:persistence-flushed';

async function flushRendererPersistence(): Promise<void> {
  const owner = mainWindow;
  if (!owner || owner.isDestroyed() || owner.webContents.isDestroyed()) return;
  const token = randomUUID();
  await new Promise<void>((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      ipcMain.removeListener(PERSISTENCE_FLUSHED, acknowledge);
      resolve();
    };
    const acknowledge = (event: Electron.IpcMainEvent, received: unknown) => {
      if (event.sender === owner.webContents && received === token) finish();
    };
    const timeout = setTimeout(finish, 2500);
    ipcMain.on(PERSISTENCE_FLUSHED, acknowledge);
    try {
      owner.webContents.send(PERSISTENCE_FLUSH_REQUEST, token);
    } catch {
      finish();
    }
  });
}

/** Tell terminal commands where this app's backend listens. */
function publishDiscovery(): void {
  const backend = supervisor;
  if (!backend || quitPreparation) return;
  const record = {
    schema: 1 as const,
    stage: backend.status.stage,
    url: backend.baseUrl,
    pid: process.pid,
    version: __APP_VERSION__,
    headless: headlessOwner,
    window: windowUse.inUse(isLiveWindow(mainWindow)),
    remote: backend.connection.remote,
  };
  const serialized = JSON.stringify(record);
  if (serialized === publishedDiscovery) return;
  try {
    writeDiscovery(DISCOVERY_DIR, record);
    publishedDiscovery = serialized;
  } catch (error) {
    // Filesystem errors embed the userData path (and so the account name): log the code only.
    const code = (error as NodeJS.ErrnoException | null)?.code ?? 'unknown';
    console.warn(`[headless] Could not publish the backend address (${code})`);
  }
}

async function readBackendActivity(backend: BackendSupervisor): Promise<BackendActivity | null> {
  // A remote backend is not ours to keep alive; only the clock decides.
  if (backend.connection.remote) return { inflight: 0, busy: [], idle_seconds: Infinity };
  try {
    const response = await fetch(`${backend.baseUrl}/system/activity`, {
      headers: backend.requestHeaders(),
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) return null;
    const body = (await response.json()) as Partial<BackendActivity>;
    return typeof body.inflight === 'number' &&
      Array.isArray(body.busy) &&
      typeof body.idle_seconds === 'number'
      ? (body as BackendActivity)
      : null;
  } catch {
    return null;
  }
}

function terminalCommandOptions(): TerminalCommandOptions {
  return {
    platform: process.platform,
    home: homedir(),
    resources: process.resourcesPath,
    appImage: process.env.APPIMAGE,
    snap: process.env.SNAP,
    path: process.env.PATH,
    shell: process.env.SHELL,
  };
}

async function stopTunnel(): Promise<void> {
  const closingProxy = tunnelProxy;
  tunnelProxy = null;
  const closingForwarder = tunnelForwarder;
  tunnelForwarder = null;
  await Promise.allSettled([
    closingProxy?.close() ?? Promise.resolve(),
    closingForwarder?.close() ?? Promise.resolve(),
  ]);
}

async function startTunnelForActiveSession(generation: number): Promise<void> {
  const bridge = nimiBridge;
  const backend = supervisor;
  if (quitting || generation !== tunnelGeneration || !bridge || !backend) return;

  await stopTunnel();
  if (quitting || generation !== tunnelGeneration) return;

  const forwarder = await createTunnelAuthForwarder({
    targetOrigin: backend.baseUrl,
    workerSecret: backend.workerSecret,
    routes: VOICESTUDIO_TUNNEL_ROUTES,
  });
  if (quitting || generation !== tunnelGeneration) {
    await forwarder.close().catch(() => undefined);
    return;
  }
  tunnelForwarder = forwarder;
  try {
    const proxy = await bridge.startLocalAppTunnel({
      baseUrl: forwarder.baseUrl,
      routes: VOICESTUDIO_TUNNEL_ROUTES,
      locationPolicy: 'strip',
      onClosed: () => {
        if (tunnelProxy === proxy) tunnelProxy = null;
        if (tunnelForwarder === forwarder) {
          tunnelForwarder = null;
          void forwarder.close().catch(() => undefined);
        }
      },
    });
    if (quitting || generation !== tunnelGeneration) {
      await proxy.close().catch(() => undefined);
      await forwarder.close().catch(() => undefined);
      return;
    }
    tunnelProxy = proxy;
  } catch (error) {
    if (tunnelForwarder === forwarder) tunnelForwarder = null;
    await forwarder.close().catch(() => undefined);
    throw error;
  }
}

async function tearDownNativeResources(): Promise<void> {
  tunnelGeneration += 1;
  const remoteTeardown = stopTunnel();
  const bridge = nimiBridge;
  nimiBridge = null;
  try {
    bridge?.unregister();
  } catch (error) {
    mainErrors.record(error, 'unhandledRejection');
  }
  const diagnosticTeardown = diagnostics?.close() ?? Promise.resolve();
  idleShutdown?.stop();
  idleShutdown = null;
  publishedDiscovery = '';
  try {
    clearDiscovery(DISCOVERY_DIR, process.pid);
  } catch {
    /* a stale record is harmless: terminal commands verify the backend */
  }
  try {
    closeWatch?.();
  } finally {
    closeWatch = null;
  }
  try {
    closeCapture?.();
  } finally {
    closeCapture = null;
  }
  try {
    tray?.destroy();
  } finally {
    tray = null;
  }
  const proxyTeardown = closeDevProxy?.() ?? Promise.resolve();
  closeDevProxy = null;
  await Promise.allSettled([
    remoteTeardown,
    supervisor?.shutdown() ?? Promise.resolve(),
    proxyTeardown,
    diagnosticTeardown,
  ]);
  try {
    closeDirectoryScopes?.();
  } finally {
    closeDirectoryScopes = null;
  }
}

function beginOrderlyQuit(flushPersistence = true): Promise<void> {
  if (quitPreparation) return quitPreparation;
  quitPreparation = (async () => {
    if (flushPersistence) await flushRendererPersistence();
    const teardown = tearDownNativeResources();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<void>((resolve) => {
      timer = setTimeout(resolve, 5000);
    });
    try {
      await Promise.race([teardown, timeout]);
    } finally {
      if (timer) clearTimeout(timer);
    }
  })().finally(() => {
    quitting = true;
    if (relaunchIntent) {
      // A launch arrived while this instance was stopping: start it afresh.
      // An AppImage's mount disappears with this process, so relaunch the image.
      // Keep this process's profile and launcher switches (e.g. Snap's --no-sandbox).
      try {
        const args = relaunchArguments(relaunchIntent, process.argv);
        app.relaunch(process.env.APPIMAGE ? { execPath: process.env.APPIMAGE, args } : { args });
      } catch (error) {
        mainErrors.record(error, 'unhandledRejection');
      }
    }
    app.quit();
  });
  return quitPreparation;
}

function brandIconPath(file: string): string {
  return app.isPackaged
    ? join(process.resourcesPath, 'brand', file)
    : join(backendRoot(), 'electron', 'build', 'icons', file);
}

ipcMain.handle('terminal:status', (event) => {
  assertTrustedMainFrame(event, mainWindow);
  return terminalCommandStatus(terminalCommandOptions());
});
ipcMain.handle('terminal:add-to-path', (event) => {
  assertTrustedMainFrame(event, mainWindow);
  return addTerminalCommandToPath(terminalCommandOptions());
});

ipcMain.handle('app:get-close-to-tray', (event) => {
  assertTrustedMainFrame(event, mainWindow);
  return closeToTray;
});
ipcMain.handle('app:set-close-to-tray', (event, enabled: unknown) => {
  assertTrustedMainFrame(event, mainWindow);
  if (typeof enabled !== 'boolean') throw new Error('Invalid close-to-tray setting');
  // Throws when the write fails, so the renderer never sees an unsaved value confirmed.
  saveCloseToTray(app.getPath('userData'), enabled);
  closeToTray = enabled;
  return closeToTray;
});

ipcMain.handle(
  'app:is-fullscreen',
  (event) => {
    const owner = BrowserWindow.fromWebContents(event.sender);
    assertTrustedMainFrame(event, owner);
    return owner?.isFullScreen() ?? false;
  },
);

function createWindow(): BrowserWindow {
  const appUrl =
    is.dev && process.env.ELECTRON_RENDERER_URL
      ? process.env.ELECTRON_RENDERER_URL
      : `${APP_ORIGIN}/index.html`;
  console.info('[renderer] loading', appUrl);
  const win = new BrowserWindow({
    icon: nativeAppIconPath,
    width: 1280,
    height: 820,
    minWidth: 960,
    minHeight: 640,
    show: false,
    backgroundColor: BACKGROUND,
    titleBarStyle: 'hidden',
    ...(process.platform === 'darwin'
      ? { trafficLightPosition: MAC_TRAFFIC_LIGHTS }
      : { titleBarOverlay: OVERLAY }),
    webPreferences: {
      preload: PRELOAD_PATH,
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
    },
  });

  win.on('enter-full-screen', () => win.webContents.send('app:fullscreen', true));
  win.on('leave-full-screen', () => win.webContents.send('app:fullscreen', false));
  win.on('ready-to-show', () => activateLiveWindow(win));
  win.webContents.on('did-finish-load', () => console.info('[renderer] loaded', win.webContents.getURL()));
  win.webContents.on('did-fail-load', (_event, code, description, url) => console.error('[renderer] failed', code, description, url));
  win.on('show', () => {
    // Any show (tray, dock, second launch, shortcut) wins over a close still flushing.
    windowUse.show();
    publishDiscovery();
  });
  win.on('session-end', () => {
    // Windows is logging off or shutting down: never hide the window instead.
    sessionEnding = true;
  });
  win.on('close', (event) => {
    const action = decideWindowClose({
      platform: process.platform,
      headlessOwner,
      quitting,
      quitRequested: sessionEnding || quitPreparation !== null,
      closeToTray,
      trayAvailable: tray !== null,
    });
    if (action === 'allow') return;
    event.preventDefault();
    if (action === 'quit') {
      observeMainProcessTask(beginOrderlyQuit(), mainErrors, 'Orderly quit');
      return;
    }
    if (action === 'hide') {
      // Hide first, flush after: the renderer stays alive while hidden, and a
      // show that arrives mid-flush (tray click, second launch) is never undone.
      win.hide();
      windowUse.hide();
      publishDiscovery();
      observeMainProcessTask(flushRendererPersistence(), mainErrors, 'Window persistence flush');
      return;
    }
    // Destroy is for a terminal-started app (or macOS), which returns to headless
    // and lets its idle timer decide. A show during the flush cancels it.
    const stillClosing = windowUse.beginClose();
    observeMainProcessTask(
      flushRendererPersistence().finally(() => {
        if (win.isDestroyed() || !stillClosing()) return;
        win.destroy();
      }),
      mainErrors,
      'Window persistence flush',
    );
  });
  win.on('closed', () => {
    if (mainWindow === win) mainWindow = null;
    windowUse.show();
    if (headlessOwner) {
      if (process.platform === 'darwin') app.dock?.hide();
      idleShutdown?.touch();
      publishDiscovery();
      return;
    }
    if (process.platform !== 'darwin' && !quitting) app.quit();
  });
  wireWindowMaximizeEvents(win);
  installBlankWindowGuard(
    win,
    appUrl,
    app.getLocale(),
    process.env.ELECTRON_RENDERER_URL,
    async () => {
      await win.webContents.session.clearCache();
      app.relaunch();
      // The independent fallback has no mounted persistence handler to flush.
      await beginOrderlyQuit(false);
    },
  );

  win.webContents.setWindowOpenHandler(({ url }) => {
    void openOutside(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (event, url) => {
    if (isOwnUrl(url)) return;
    event.preventDefault();
    void openOutside(url);
  });

  if (is.dev && process.env.ELECTRON_RENDERER_URL) {
    // The blank-window guard owns bounded renderer recovery; consume the load
    // promise so a transient dev-server/package read failure is not uncaught.
    void win.loadURL(appUrl).catch(() => {});
    if (shouldOpenDevTools()) win.webContents.openDevTools({ mode: 'detach' });
  } else {
    void win.loadURL(appUrl).catch(() => {});
  }
  return win;
}

/** Open (or focus) the window in this process, e.g. for a launch from the menu. */
function showWindow(navigateTo?: string): void {
  if (quitPreparation) return;
  if (!isLiveWindow(mainWindow)) mainWindow = createWindow();
  if (process.platform === 'darwin') void app.dock?.show();
  windowUse.show();
  activateLiveWindow(mainWindow);
  idleShutdown?.touch();
  publishDiscovery();
  const win = mainWindow;
  if (navigateTo && win) {
    const navigate = () => sendToLiveWindow(win, 'app:navigate', navigateTo);
    if (win.webContents.isLoading()) win.webContents.once('did-finish-load', navigate);
    else navigate();
  }
}

/** Act on a later launch of the app, delivered by the single-instance lock. */
function handleLaunch(intent: LaunchIntent): void {
  if (quitPreparation) {
    if (!intent.stop) relaunchIntent = intent;
    return;
  }
  if (intent.stop) {
    // `voicestudio stop` never closes a window the user is working in; one
    // hidden to the tray is not in use, and still flushes its renderer first.
    const stop = decideTerminalStop({
      windowLive: isLiveWindow(mainWindow),
      hiddenToTray: windowUse.hiddenToTray,
    });
    if (stop.quit)
      observeMainProcessTask(beginOrderlyQuit(stop.flush), mainErrors, 'Terminal stop');
    return;
  }
  if (intent.checkUpdates) {
    showWindow('/settings/updates');
    checkForUpdates?.();
    return;
  }
  if (intent.headless) {
    // Another terminal command: already running, so this only counts as use.
    idleShutdown?.touch();
    return;
  }
  showWindow();
}

function isOwnUrl(url: string): boolean {
  const dev = process.env.ELECTRON_RENDERER_URL;
  return isTrustedRenderer(url, dev);
}

async function openOutside(url: string): Promise<void> {
  try {
    const parsed = new URL(url);
    if (
      parsed.protocol === 'http:' ||
      parsed.protocol === 'https:' ||
      parsed.protocol === 'mailto:'
    ) {
      await shell.openExternal(parsed.toString());
    }
  } catch {
    /* unparsable URLs are simply dropped */
  }
}

const singleInstance = process.env.VOICESTUDIO_ALLOW_MULTIPLE_INSTANCES !== '1';
// A dev restart starts the new Electron before the old one has let go of the lock.
const devInstance =
  singleInstance && !app.isPackaged ? devInstanceFile(app.getPath('userData')) : null;
if (devInstance) waitForPreviousDevInstance({ file: devInstance });
if (singleInstance && !app.requestSingleInstanceLock()) {
  app.quit();
} else if (launchIntent.stop) {
  // `--stop` with nothing running: there is nothing to stop or start.
  app.exit(0);
} else {
  if (devInstance) recordDevInstance(devInstance);
  const reports = new DiagnosticReports({
    directory: join(app.getPath('userData'), 'diagnostics'),
    identity: {
      app_version: __APP_VERSION__,
      build_commit: __BUILD_COMMIT__,
      platform:
        ({ win32: 'windows', darwin: 'macos', linux: 'linux' } as Record<string, string>)[
          process.platform
        ] ?? 'unknown',
      arch: process.arch === 'ia32' ? 'x86' : process.arch,
    },
  });
  diagnostics = reports;
  process.env.OMNIVOICE_DIAGNOSTICS_DIR = reports.directory;
  const diagnosticReady = reports.initialize();
  installDiagnosticProcessCapture(reports);
  registerDiagnosticIpc(
    reports,
    (event) => assertTrustedMainFrame(event, mainWindow),
    diagnosticReady,
  );
  const diagnosticStatus = new DiagnosticStatusObserver(reports);
  app.on('render-process-gone', (_event, contents, details) => {
    if (!isLiveWindow(mainWindow) || contents !== mainWindow.webContents) return;
    captureProcessGone(
      reports,
      true,
      details.reason,
      details.exitCode,
      quitting || Boolean(quitPreparation),
    );
  });
  app.on('child-process-gone', (_event, details) => {
    captureProcessGone(
      reports,
      false,
      details.reason,
      details.exitCode,
      quitting || Boolean(quitPreparation),
      details.type,
    );
  });
  let initialized: Promise<void> = Promise.resolve();
  app.on('second-instance', (_event, argv) => {
    const intent = parseLaunchIntent(argv);
    void initialized.then(() => handleLaunch(intent));
  });

  initialized = app
    .whenReady()
    .then(async () => {
      electronApp.setAppUserModelId(APP_ID);
      if (app.isPackaged) {
        try {
          setUpTerminalCommand(
            terminalCommandOptions(),
            join(app.getPath('userData'), TERMINAL_COMMAND_STATE),
          );
        } catch (error) {
          // Only the error code: filesystem messages carry the user's home path.
          console.warn(
            '[terminal-command] Could not set up the terminal command:',
            (error as NodeJS.ErrnoException)?.code ?? 'unknown error',
          );
        }
      }
      if (headlessOwner && process.platform === 'darwin') app.dock?.hide();
      if (process.platform === 'darwin') installMacApplicationMenu(app, Menu, __APP_VERSION__);
      installRendererPermissions(session.defaultSession, process.env.ELECTRON_RENDERER_URL);
      app.on('browser-window-created', (_event, window) => optimizer.watchWindowShortcuts(window));
      closeDirectoryScopes = restoreSecurityScopedDirectories();

      let jobs: NimiJobs | undefined;
      let sessionReadyPendingTunnel = false;
      const nimi = registerNimiHost(
        supervisedRenderer || APP_ORIGIN + '/index.html',
        () => {
          tunnelGeneration += 1;
          sessionReadyPendingTunnel = false;
          jobs?.invalidate();
          supervisor?.cancelTasks();
          void stopTunnel();
        },
        (services) => {
          jobs = new NimiJobs(services);
          if (supervisor) {
            const generation = tunnelGeneration;
            void startTunnelForActiveSession(generation).catch((error: unknown) => {
              if (quitting || generation !== tunnelGeneration) return;
              const failure = error as {
                message?: string;
                reasonCode?: string;
                reasonMetadata?: Readonly<Record<string, string>>;
              };
              mainErrors.record(
                {
                  operation: 'VoiceStudio pc-app-tunnel startup',
                  message: failure.message ?? String(error),
                  reasonCode: failure.reasonCode,
                  reasonMetadata: failure.reasonMetadata,
                },
                'unhandledRejection',
              );
            });
          } else {
            sessionReadyPendingTunnel = true;
          }
        },
      );
      nimiBridge = nimi;
      jobs ??= new NimiJobs(nimi.services);
      const backend = new BackendSupervisor({
        run: async (operation, input, signal) => {
          await nimi.prepareSession(signal);
          signal.throwIfAborted();
          return jobs!.run(operation, input, signal);
        },
      });
      supervisor = backend;
      if (sessionReadyPendingTunnel) {
        sessionReadyPendingTunnel = false;
        const generation = tunnelGeneration;
        void startTunnelForActiveSession(generation).catch((error: unknown) => {
          if (quitting || generation !== tunnelGeneration) return;
          const failure = error as {
            message?: string;
            reasonCode?: string;
            reasonMetadata?: Readonly<Record<string, string>>;
          };
          mainErrors.record(
            {
              operation: 'VoiceStudio pc-app-tunnel startup',
              message: failure.message ?? String(error),
              reasonCode: failure.reasonCode,
              reasonMetadata: failure.reasonMetadata,
            },
            'unhandledRejection',
          );
        });
      }
      console.log(`[supervisor] backend root: ${backendRoot()} (packaged=${app.isPackaged})`);
      backend.subscribe((s) => {
        diagnosticStatus.observe(s);
        const detail = s.message ? ` — ${s.message}` : '';
        console.log(`[supervisor] stage=${s.stage} managed=${s.managed} port=${s.port}${detail}`);
        publishDiscovery();
      });
      installAppProtocol(
        () => backend.baseUrl,
        RENDERER_DIR,
        () => backend.requestHeaders(),
      );
      registerIpc(
        backend,
        () => mainWindow,
        async () => {
          quitting = true;
          await tearDownNativeResources();
          app.exit(0);
        },
        (work) => runDiagnosticOperation(reports, work),
      );
      if (is.dev) {
        const proxy = await startDevBackendProxy(
          () => backend.baseUrl,
          () => backend.requestHeaders(),
          electronProxyPort(process.env.VOICESTUDIO_ELECTRON_PROXY_PORT),
          process.env.ELECTRON_RENDERER_URL
            ? [new URL(process.env.ELECTRON_RENDERER_URL).origin]
            : [],
        );
        closeDevProxy = proxy.close;
      }
      if (!headlessOwner) mainWindow = createWindow();
      if (launchIntent.checkUpdates) handleLaunch(launchIntent);
      closeWatch = installWatchFolders(
        () => mainWindow,
        () => backend.baseUrl,
        () => backend.requestHeaders(),
      );
      if (process.platform === 'darwin') {
        const icon = nativeImage.createFromPath(
          app.isPackaged ? brandIconPath('icon-macos.png') : nativeAppIconPath,
        );
        app.dock?.setIcon(icon);
      }
      tray = new Tray(createTrayIcon(brandIconPath('32x32.png')));
      tray.setToolTip(PRODUCT_NAME);
      closeCapture = installNativeCapture(PRELOAD_PATH, tray, () => mainWindow);
      tray.on('click', () => showWindow());
      observeMainProcessTask(
        runDiagnosticOperation(reports, () => backend.start()),
        mainErrors,
        'Backend startup',
      );
      if (headlessOwner) {
        idleShutdown = new IdleShutdown({
          idleMs: idleShutdownMs(),
          hasWindow: () => isLiveWindow(mainWindow),
          stage: () => backend.status.stage,
          readActivity: () => readBackendActivity(backend),
          onIdle: () => {
            console.log('[headless] No terminal use for the idle period; stopping.');
            observeMainProcessTask(beginOrderlyQuit(false), mainErrors, 'Idle shutdown');
          },
        });
        idleShutdown.start();
      }

      app.on('activate', () => {
        // A window hidden to the tray is live but not visible.
        if (needsRestore({ live: isLiveWindow(mainWindow), visible: !!mainWindow?.isVisible() }))
          showWindow();
      });
    })
    .catch((error) => {
      // Keep initialization failures out of Node's unhandled-rejection path,
      // while retaining durable evidence for the next launch and repair agent.
      mainErrors.record(error, 'unhandledRejection');
      console.error('[startup] Electron initialization failed', error);
      app.exit(1);
    });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin' && !headlessOwner) app.quit();
  });

  // The first pass gives renderer persistence a bounded chance to settle, then
  // tears native resources down. The second pass exits without re-entering.
  app.on('before-quit', (event) => {
    if (quitting) return;
    event.preventDefault();
    observeMainProcessTask(beginOrderlyQuit(), mainErrors, 'Orderly quit');
  });
}
