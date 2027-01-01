import { app } from "electron";
import type { Channel, Device, GuideChannel, Program, ScanStatus } from "../src/types";
import * as lib from "./libhdhomerun";

type Json = Record<string, unknown>;

const str = (v: unknown, fallback = ""): string => (typeof v === "string" ? v : fallback);
const num = (v: unknown): number => (typeof v === "number" ? v : 0);
const list = (v: unknown): Json[] => (Array.isArray(v) ? v : []);
const strings = (v: unknown): string[] =>
  Array.isArray(v) ? v.filter((s): s is string => typeof s === "string") : [];

const request = async (url: string, init?: RequestInit): Promise<Response> => {
  let res: Response;
  try {
    res = await fetch(url, {
      ...init,
      headers: { "User-Agent": `HDHRMPV/${app.getVersion()}` },
    });
  } catch (e) {
    // fetch hides the network error in `cause`
    const cause = e instanceof Error && e.cause instanceof Error ? e.cause.message : "";
    throw new Error(`Request to ${new URL(url).host} failed${cause && `: ${cause}`}`);
  }
  if (!res.ok) throw new Error(`${new URL(url).host} answered HTTP ${res.status}`);
  return res;
};

const getJson = async (url: string): Promise<unknown> => (await request(url)).json();

const getArray = async (url: string): Promise<Json[]> => {
  const body = await getJson(url);
  if (!Array.isArray(body)) throw new Error(`Unexpected response from ${new URL(url).host}`);
  return body;
};

export const discover = async (): Promise<Device[]> => {
  const devices = new Map<string, Device>();
  const add = (d: Device) => devices.has(d.id) || devices.set(d.id, d);

  const found = await lib.discover().catch((e) => {
    console.error("libhdhomerun discovery failed:", e);
    return [];
  });
  for (const d of found) {
    add(
      await connect(d.ip).catch(() => ({
        id: d.deviceId,
        friendlyName: "HDHomeRun",
        model: "",
        firmware: "",
        ip: d.ip,
        baseUrl: d.baseUrl,
        lineupUrl: `${d.baseUrl}/lineup.json`,
        deviceAuth: d.deviceAuth,
        tunerCount: d.tunerCount,
      })),
    );
  }

  if (devices.size === 0) {
    const ips = await cloudDiscover().catch(() => []);
    for (const ip of ips.length ? ips : ["hdhomerun.local"]) {
      await connect(ip).then(add, () => {});
    }
  }
  return [...devices.values()];
};

const cloudDiscover = async (): Promise<string[]> =>
  (await getArray("https://ipv4-api.hdhomerun.com/discover"))
    .map((e) => str(e.LocalIP))
    .filter(Boolean);

export const connect = async (ip: string): Promise<Device> => {
  const d = (await getJson(`http://${ip}/discover.json`)) as Json;
  const baseUrl = str(d.BaseURL, `http://${ip}`);
  return {
    id: str(d.DeviceID),
    friendlyName: str(d.FriendlyName, "HDHomeRun"),
    model: str(d.ModelNumber),
    firmware: str(d.FirmwareVersion),
    ip,
    baseUrl,
    lineupUrl: str(d.LineupURL, `${baseUrl}/lineup.json`),
    deviceAuth: str(d.DeviceAuth),
    tunerCount: num(d.TunerCount),
  };
};

export const lineup = async (lineupUrl: string): Promise<Channel[]> =>
  (await getArray(lineupUrl)).map((c) => ({
    guideNumber: str(c.GuideNumber),
    guideName: str(c.GuideName),
    url: str(c.URL),
    hd: num(c.HD),
    drm: num(c.DRM),
    videoCodec: str(c.VideoCodec),
    audioCodec: str(c.AudioCodec),
  }));

const program = (p: Json): Program => ({
  startTime: num(p.StartTime),
  endTime: num(p.EndTime),
  title: str(p.Title),
  episodeTitle: str(p.EpisodeTitle),
  episodeNumber: str(p.EpisodeNumber),
  synopsis: str(p.Synopsis),
  imageUrl: str(p.ImageURL),
  filter: strings(p.Filter),
});

export const guide = async (deviceAuth: string): Promise<GuideChannel[]> => {
  const query = new URLSearchParams({ DeviceAuth: deviceAuth });
  return (await getArray(`https://api.hdhomerun.com/api/guide.php?${query}`)).map((c) => ({
    guideNumber: str(c.GuideNumber),
    guideName: str(c.GuideName),
    affiliate: str(c.Affiliate),
    imageUrl: str(c.ImageURL),
    guide: list(c.Guide).map(program),
  }));
};

const postLineup = async (ip: string, params: Record<string, string>): Promise<void> => {
  await request(`http://${ip}/lineup.post?${new URLSearchParams(params)}`, { method: "POST" });
};

export const startScan = (ip: string, source: string) => postLineup(ip, { scan: "start", source });

export const abortScan = (ip: string) => postLineup(ip, { scan: "abort" });

export const scanStatus = async (ip: string): Promise<ScanStatus> => {
  const s = (await getJson(`http://${ip}/lineup_status.json`)) as Json;
  return {
    scanInProgress: num(s.ScanInProgress),
    progress: num(s.Progress),
    found: num(s.Found),
    scanPossible: num(s.ScanPossible),
    source: str(s.Source),
    sourceList: strings(s.SourceList),
  };
};
