import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // file:// pages need relative asset URLs
  base: "./",
  // localStorage settings depend on the port
  server: { port: 1420, strictPort: true },
});
