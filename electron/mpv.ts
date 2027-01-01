import { spawn } from "node:child_process";
import { existsSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const binary = (): string => {
  if (process.env.MPV_PATH) return process.env.MPV_PATH;
  // Node selects the mpv.com console wrapper without `.exe`
  if (process.platform === "win32") return "mpv.exe";
  return (
    // Finder does not supply the shell PATH
    ["/opt/homebrew/bin/mpv", "/usr/local/bin/mpv", "/usr/bin/mpv", "/snap/bin/mpv"].find((p) =>
      existsSync(p),
    ) ?? "mpv"
  );
};

// system mpv must not load AppImage libraries
const environment = (): NodeJS.ProcessEnv => {
  const { APPDIR, LD_LIBRARY_PATH, ...env } = process.env;
  if (!APPDIR) return process.env;
  const libs = (LD_LIBRARY_PATH ?? "").split(":").filter((p) => p && !p.startsWith(APPDIR));
  return libs.length ? { ...env, LD_LIBRARY_PATH: libs.join(":") } : env;
};

// `--input-conf` replaces the input.conf of the user
const backToQuitArgs = (): string[] => {
  const script = path.join(tmpdir(), "hdhr-mpv-back.lua");
  try {
    writeFileSync(
      script,
      `mp.add_forced_key_binding("ESC", "hdhr_quit_esc", function() mp.command("quit") end)\n` +
        `mp.add_forced_key_binding("BS", "hdhr_quit_bs", function() mp.command("quit") end)\n`,
    );
    return [`--script=${script}`];
  } catch {
    return [];
  }
};

export const launch = (url: string, title: string, args: string[]): Promise<void> => {
  // mpv reads a URL with a `--` prefix as an option
  if (!/^https?:\/\//i.test(url)) return Promise.reject(new Error(`Not a stream URL: ${url}`));

  return new Promise((resolve, reject) => {
    const child = spawn(
      binary(),
      [url, ...args, ...backToQuitArgs(), `--force-media-title=${title}`],
      // playback continues after the app closes
      { detached: true, stdio: "ignore", env: environment() },
    );
    child.once("error", (e) =>
      reject(new Error(`Could not launch mpv (${e.message}). Is mpv installed and on PATH?`)),
    );
    child.once("spawn", () => {
      child.unref();
      resolve();
    });
  });
};
