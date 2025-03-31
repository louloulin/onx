import { APP_NAME, APP_SCHEMA, MainChannels } from '@onlook/models/constants';
import { BrowserWindow, app, shell } from 'electron';
import fixPath from 'fix-path';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { sendAnalytics } from './analytics';
import { handleAuthCallback, setupAuthAutoRefresh } from './auth';
import { listenForIpcMessages } from './events';
import runManager from './run';
import { updater } from './update';

// Help main inherit $PATH defined in dotfiles (.bashrc/.bash_profile/.zshrc/etc).
fixPath();

export let mainWindow: BrowserWindow | null = null;
const require = createRequire(import.meta.url);
export const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Constants
const MAIN_DIST = path.join(__dirname, '../../dist-electron');
const RENDERER_DIST = path.join(__dirname, '../../dist');
const PRELOAD_PATH = path.join(__dirname, '../preload/index.js');
const INDEX_HTML = path.join(RENDERER_DIST, 'index.html');
const VITE_DEV_SERVER_URL = process.env.VITE_DEV_SERVER_URL;
let cleanupComplete = false;

// Environment setup
const setupEnvironment = () => {
    process.env.APP_ROOT = path.join(__dirname, '../..');
    process.env.WEBVIEW_PRELOAD_PATH = path.join(__dirname, '../preload/webview.js');
    process.env.APP_VERSION = app.getVersion();
    process.env.VITE_PUBLIC = VITE_DEV_SERVER_URL
        ? path.join(process.env.APP_ROOT, 'public')
        : RENDERER_DIST;
};

// Platform-specific configurations
const configurePlatformSpecifics = () => {
    if (os.release().startsWith('6.1')) {
        app.disableHardwareAcceleration();
    }

    if (process.platform === 'win32') {
        app.setAppUserModelId(app.getName());
    }
};

// Protocol setup
const setupProtocol = () => {
    try {
        console.log(`为应用注册协议处理程序: ${APP_SCHEMA}://`);

        if (process.defaultApp && process.argv.length >= 2) {
            app.setAsDefaultProtocolClient(APP_SCHEMA, process.execPath, [
                path.resolve(process.argv[1]),
            ]);
        } else {
            app.setAsDefaultProtocolClient(APP_SCHEMA);
        }

        // 在process.argv中检查是否有协议URL (Windows处理)
        const protocolUrl = process.argv.find((arg) => arg.startsWith(`${APP_SCHEMA}://`));
        if (protocolUrl) {
            console.log('启动时发现协议URL:', protocolUrl);

            // 当应用准备好时处理协议URL
            app.on('ready', () => {
                setTimeout(() => {
                    handleAuthCallback(protocolUrl);
                }, 1000); // 延迟执行以确保应用已准备好
            });
        }

        console.log('协议处理程序设置完成');
    } catch (error) {
        console.error('设置协议处理程序时出错:', error);
    }
};

const createWindow = () => {
    mainWindow = new BrowserWindow({
        title: APP_NAME,
        minWidth: 800,
        icon: path.join(process.env.VITE_PUBLIC, 'favicon.ico'),
        titleBarStyle: 'hiddenInset',
        frame: false,
        webPreferences: {
            preload: PRELOAD_PATH,
            webviewTag: true,
        },
    });
    return mainWindow;
};

const loadWindowContent = (win: BrowserWindow) => {
    VITE_DEV_SERVER_URL ? win.loadURL(VITE_DEV_SERVER_URL) : win.loadFile(INDEX_HTML);
};

const initMainWindow = () => {
    const win = createWindow();
    win.maximize();
    loadWindowContent(win);
    win.webContents.setWindowOpenHandler(({ url }) => {
        if (url.startsWith('https:')) {
            shell.openExternal(url);
        }
        return { action: 'deny' };
    });

    setupAuthAutoRefresh();
};

const setupAppEventListeners = () => {
    app.whenReady().then(() => {
        initMainWindow();
    });

    app.on('ready', () => {
        updater.listen();
        sendAnalytics('start app');
    });

    app.on('window-all-closed', async () => {
        if (process.platform !== 'darwin') {
            mainWindow = null;
            app.quit();
        }
    });

    if (process.platform === 'win32') {
        const gotTheLock = app.requestSingleInstanceLock();

        if (!gotTheLock) {
            app.quit();
        } else {
            app.on('second-instance', (e, argv) => {
                if (mainWindow) {
                    if (mainWindow.isMinimized()) {
                        mainWindow.restore();
                    }
                    mainWindow.focus();

                    // Windows下处理深层链接
                    const protocolUrl = argv.find((arg) => arg.startsWith(`${APP_SCHEMA}:`));
                    if (protocolUrl) {
                        handleAuthCallback(protocolUrl);
                    }
                }
            });
        }
    }

    app.on('activate', () => {
        BrowserWindow.getAllWindows().length
            ? BrowserWindow.getAllWindows()[0].focus()
            : initMainWindow();
    });

    app.on('open-url', (event, url) => {
        event.preventDefault();
        if (url.startsWith(`${APP_SCHEMA}://auth`)) {
            handleAuthCallback(url);
        }
    });

    async function cleanUp() {
        // Timeout after 10 seconds
        const timeoutPromise = new Promise((_, reject) => {
            setTimeout(() => reject(new Error('Cleanup timeout')), 10000);
        });

        try {
            await Promise.race([
                Promise.all([
                    mainWindow?.webContents.send(MainChannels.CLEAN_UP_BEFORE_QUIT),
                    runManager?.stopAll(),
                ]),
                timeoutPromise,
            ]);
        } catch (error) {
            // 避免在清理过程中记录错误，防止EPIPE错误
        }
    }

    app.on('before-quit', (event) => {
        if (!cleanupComplete) {
            cleanupComplete = false;
            event.preventDefault();
            cleanUp()
                .catch((error) => {
                    // 避免在应用退出时记录错误，可能导致EPIPE
                    // console.error('Cleanup failed:', error);
                    app.quit();
                })
                .finally(() => {
                    cleanupComplete = true;
                    app.quit();
                });
        }
    });

    app.on('quit', () => {
        try {
            // 安全地发送分析数据，避免在标准输出关闭后写入
            if (process.stdout.writable) {
                sendAnalytics('quit app');
            }
        } catch (error) {
            // 静默处理任何错误
        }
    });
};

// Main function
const main = async () => {
    if (!app.requestSingleInstanceLock()) {
        app.quit();
        process.exit(0);
    }

    setupEnvironment();
    configurePlatformSpecifics();
    setupProtocol();
    setupAppEventListeners();
    listenForIpcMessages();
};

main();
