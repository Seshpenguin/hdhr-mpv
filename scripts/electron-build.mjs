import { copyFileSync, existsSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const root = fileURLToPath(new URL("..", import.meta.url));

export const buildElectron = async () => {
  const addon = `${root}native/build/Release/hdhomerun.node`;
  if (!existsSync(addon)) {
    throw new Error("libhdhomerun addon not built; run `npm run build:native` first");
  }
  await build({
    absWorkingDir: root,
    entryPoints: ["electron/main.ts", "electron/preload.ts"],
    outdir: "dist-electron",
    // sandboxed preload scripts must be CommonJS
    format: "cjs",
    outExtension: { ".js": ".cjs" },
    platform: "node",
    target: "node22",
    bundle: true,
    external: ["electron"],
    logLevel: "warning",
  });
  mkdirSync(`${root}dist-electron`, { recursive: true });
  copyFileSync(addon, `${root}dist-electron/hdhomerun.node`);
};

if (process.argv[1] === fileURLToPath(import.meta.url)) await buildElectron();
