import { app, BrowserWindow, ipcMain, Menu } from "electron";
import path from "node:path";
import * as hdhomerun from "./hdhomerun";
import { CHANNEL, type Commands, type Reply } from "./ipc";
import { tunerStatus } from "./libhdhomerun";
import * as mpv from "./mpv";

const commands: Commands = {
  discover_devices: hdhomerun.discover,
  connect_device: hdhomerun.connect,
  get_lineup: hdhomerun.lineup,
  get_guide: hdhomerun.guide,
  start_scan: hdhomerun.startScan,
  abort_scan: hdhomerun.abortScan,
  scan_status: hdhomerun.scanStatus,
  tuner_status: tunerStatus,
  play_channel: mpv.launch,
};

ipcMain.handle(CHANNEL, async (_event, name: string, args: unknown[]): Promise<Reply<unknown>> => {
  try {
    if (!Object.hasOwn(commands, name)) throw new Error(`Unknown command: ${name}`);
    const command = commands[name as keyof Commands] as (...args: unknown[]) => Promise<unknown>;
    return { ok: true, value: await command(...args) };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
});

const createWindow = () => {
  const window = new BrowserWindow({
    title: "HDHR MPV",
    width: 1280,
    height: 800,
    minWidth: 960,
    minHeight: 640,
    backgroundColor: "#04060d",
    show: false,
    icon:
      process.platform === "linux"
        ? path.join(app.getAppPath(), "assets/logo-512.png")
        : undefined,
    webPreferences: { preload: path.join(__dirname, "preload.cjs") },
  });
  window.once("ready-to-show", () => window.show());

  window.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  window.webContents.on("will-navigate", (e) => e.preventDefault());

  // set by scripts/dev.mjs
  const devUrl = app.isPackaged ? undefined : process.env.VITE_DEV_SERVER_URL;
  if (devUrl) window.loadURL(devUrl);
  else window.loadFile(path.join(app.getAppPath(), "dist/index.html"));
};

app.whenReady().then(() => {
  // macOS shortcuts need the menu
  if (app.isPackaged && process.platform !== "darwin") Menu.setApplicationMenu(null);

  createWindow();
});

app.on("window-all-closed", () => app.quit());
