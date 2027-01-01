import type { Bridge, Commands } from "../electron/ipc";

declare global {
  interface Window {
    /** set by electron/preload.ts */
    hdhr: Bridge;
  }
}

// throws a string for direct display
const command =
  <K extends keyof Commands>(name: K) =>
  async (...args: Parameters<Commands[K]>): Promise<Awaited<ReturnType<Commands[K]>>> => {
    const reply = await window.hdhr.invoke(name, args);
    if (!reply.ok) throw reply.error;
    return reply.value as Awaited<ReturnType<Commands[K]>>;
  };

export const discoverDevices = command("discover_devices");
export const connectDevice = command("connect_device");
export const getLineup = command("get_lineup");
export const getGuide = command("get_guide");
export const startScan = command("start_scan");
export const abortScan = command("abort_scan");
export const scanStatus = command("scan_status");
export const tunerStatus = command("tuner_status");
export const playChannel = command("play_channel");
