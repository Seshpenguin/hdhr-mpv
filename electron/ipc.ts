import type { Channel, Device, GuideChannel, ScanStatus, TunerStatus } from "../src/types";

export interface Commands {
  discover_devices(): Promise<Device[]>;
  connect_device(ip: string): Promise<Device>;
  get_lineup(lineupUrl: string): Promise<Channel[]>;
  get_guide(deviceAuth: string): Promise<GuideChannel[]>;
  start_scan(ip: string, source: string): Promise<void>;
  abort_scan(ip: string): Promise<void>;
  scan_status(ip: string): Promise<ScanStatus>;
  tuner_status(ip: string, count: number): Promise<TunerStatus[]>;
  play_channel(url: string, title: string, args: string[]): Promise<void>;
}

// Electron adds a prefix to rejected handler errors
export type Reply<T> = { ok: true; value: T } | { ok: false; error: string };

export interface Bridge {
  invoke(command: keyof Commands, args: unknown[]): Promise<Reply<unknown>>;
}

export const CHANNEL = "hdhr:invoke";
