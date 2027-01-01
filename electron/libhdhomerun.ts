import { createRequire } from "node:module";
import path from "node:path";
import type { TunerStatus } from "../src/types";

export interface Discovered {
  ip: string;
  deviceId: string;
  tunerCount: number;
  deviceAuth: string;
  baseUrl: string;
}

interface RawTunerStatus {
  ok: boolean;
  channel: string;
  lock: string;
  signalPresent: boolean;
  signalStrength: number;
  signalQuality: number;
  symbolQuality: number;
  bitrate: number;
  vchannel: string;
  streaminfo: string;
  target: string;
}

interface Addon {
  discover(): Promise<Discovered[]>;
  tunerStatus(ip: string, count: number): Promise<RawTunerStatus[]>;
}

// lazy load lets the app start without the addon
let addon: Addon | undefined;
const load = (): Addon =>
  (addon ??= createRequire(__filename)(path.join(__dirname, "hdhomerun.node")) as Addon);

export const discover = async (): Promise<Discovered[]> => load().discover();

/** `8vsb:539000000` -> ["8vsb", 539000000] */
const parseChannel = (channel: string): [string, number] => {
  const i = channel.indexOf(":");
  if (i < 0) return [channel, 0];
  const freq = channel.slice(i + 1);
  return [channel.slice(0, i), /^\d+$/.test(freq) ? Number(freq) : 0];
};

const readTuners = async (ip: string, count: number): Promise<TunerStatus[]> =>
  (await load().tunerStatus(ip, count)).map((t, index) => {
    const [modulation, frequencyHz] = parseChannel(t.channel);
    const lock = t.lock || modulation;
    return {
      index,
      vchannel: t.vchannel.trim(),
      lock,
      frequencyHz,
      signalStrength: t.signalStrength,
      signalQuality: t.signalQuality,
      symbolQuality: t.symbolQuality,
      bitrate: t.bitrate,
      streaminfo: t.streaminfo.trim(),
      target: t.target.trim(),
      active: t.ok && t.signalPresent && lock !== "none" && lock !== "",
    };
  });

// slow reads can block all 4 libuv threads
const inFlight = new Map<string, Promise<TunerStatus[]>>();

export const tunerStatus = (ip: string, count: number): Promise<TunerStatus[]> => {
  const key = `${ip}/${count}`;
  let read = inFlight.get(key);
  if (!read) {
    read = readTuners(ip, count).finally(() => inFlight.delete(key));
    inFlight.set(key, read);
  }
  return read;
};
