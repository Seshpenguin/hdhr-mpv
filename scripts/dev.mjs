// changes in electron/ need a restart
import { spawn } from "node:child_process";
import electron from "electron";
import { createServer } from "vite";
import { buildElectron } from "./electron-build.mjs";

await buildElectron();

const server = await createServer();
await server.listen();

const child = spawn(electron, [".", ...process.argv.slice(2)], {
  stdio: "inherit",
  env: { ...process.env, VITE_DEV_SERVER_URL: server.resolvedUrls.local[0] },
});
child.on("close", async (code) => {
  await server.close();
  process.exit(code ?? 0);
});
