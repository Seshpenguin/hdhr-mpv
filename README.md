<p align="center">
  <img src="assets/wordmark.png" alt="HDHR MPV" width="660">
</p>

A lean, cross-platform 10-foot live-TV experience for **HDHomeRun** network
tuners — built with **Electron**, **React**, and **Tailwind**, with playback
handed off to **mpv** for reference-quality video.

Inspired by Windows Media Center and TiVo: browse a live channel guide from the
couch, then watch any channel through a hand-tuned mpv pipeline that turns a
1080i MPEG-2 broadcast into smooth, clean, progressive video.

## Pages

A remote-style tab bar (←/→ or keys 1–4) switches between:

- **Now** — channel rail with now/next, artwork and a hero detail panel.
- **Guide** — a full EPG grid: time across the top, channels down the side,
  programs as horizontal blocks (past, live and upcoming) with a live time line.
- **Signal** — per-tuner diagnostics polled live via libhdhomerun
  (`hdhomerun_device_get_tuner_status`): signal strength / quality / symbol
  quality meters, modulation, frequency, bitrate, transport-stream and codec.
- **Settings** — device info, a channel-scan modal (progress + detected
  stations), and live toggles for every stage of the mpv pipeline.

## The mpv pipeline

Selecting a channel launches mpv with:

```
--vf=bwdif=mode=send_field:parity=tff:deint=interlaced   # BWDIF 1080i → 60p with progressive frames untouched
--deband=yes --deband-iterations=2 --deband-grain=24
--scale=ewa_lanczossharp --cscale=ewa_lanczossharp --dscale=mitchell
--sigmoid-upscaling=yes
--video-sync=display-resample
--hwdec=auto-copy
```

## How it works

- **Discovery** — SiliconDust's **libhdhomerun** (vendored as a git submodule,
  compiled into a small Node-API addon under `native/`), with the cloud
  lookup and `hdhomerun.local` as fallbacks, plus manual IP entry.
- **Lineup** — channels read from the device's `lineup.json`.
- **Guide** — now/next program data, artwork and synopses from the SiliconDust
  guide API (`DeviceAuth` from `discover.json`).
- **Playback** — the main process spawns `mpv` with the curated pipeline.

All network and process work lives in Electron's main process (`electron/`); the
React UI runs sandboxed and only calls a handful of typed commands.

## Develop

```bash
git submodule update --init --recursive
npm install
npm run dev      # desktop app with live reload
npm start        # production build without an installer
npm run dist     # installers for the current OS
```

### Requirements

- [mpv](https://mpv.io) on `PATH` (or set `MPV_PATH`)
- Node 24+
- A C toolchain and Python 3 for
  [node-gyp](https://github.com/nodejs/node-gyp#installation) (GCC or Clang,
  Xcode command-line tools, or Visual Studio Build Tools)
- An HDHomeRun tuner on the same network

## Keyboard

| Key | Action |
| --- | --- |
| ← / → (or 1–4) | Switch pages |
| ↑ / ↓ (or j / k) | Browse channels (Now) |
| Enter / Space | Watch in mpv |
| Esc | Back to devices |

## Layout

```
src/
  App.tsx              state machine: scan → connect → ready
  api.ts               typed bindings to the main process
  lib.ts               time / guide-merge / formatting helpers
  settings.ts          mpv pipeline toggles + arg builder (persisted)
  components/
    Connect.tsx        discovery / device picker / manual IP
    Shell.tsx          tab nav + clock + page routing
    NowView.tsx        channel rail + hero detail
    GuideGrid.tsx      EPG time-grid
    Signal.tsx         live tuner signal meters
    Settings.tsx       device info + scan + mpv toggles
    ScanModal.tsx      channel-scan progress
electron/
  main.ts              window + command dispatch
  preload.ts           the one bridge exposed to the UI
  ipc.ts               command contract shared with src/api.ts
  hdhomerun.ts         discovery + HTTP lineup, guide, scan
  libhdhomerun.ts      typed wrapper over the native addon
  mpv.ts               mpv launch
native/
  addon.c              Node-API bridge to libhdhomerun
  binding.gyp          node-gyp build
  libhdhomerun/        git submodule (SiliconDust, LGPL-2.1)
scripts/               dev runner + main-process bundling
electron-builder.yml   installer configuration
```

## Credits & licensing

Device discovery and tuner control are powered by SiliconDust's
[libhdhomerun](https://github.com/Silicondust/libhdhomerun), vendored as a git
submodule under `native/libhdhomerun` and licensed under the **LGPL-2.1**.
It is compiled from source and linked into the addon in `native/`; because the
full source is vendored, the result stays relinkable per the LGPL. The channel
lineup and guide use SiliconDust's HTTP/cloud APIs (not part of the library).
