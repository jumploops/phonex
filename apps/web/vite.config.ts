import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const apiPort = Number.parseInt(process.env.API_PORT ?? "4000", 10);

export default defineConfig({
  plugins: [react()],
  server: {
    host: "127.0.0.1",
    port: Number.parseInt(process.env.WEB_PORT ?? "5173", 10),
    proxy: {
      "/api": `http://127.0.0.1:${apiPort}`,
      "/health": `http://127.0.0.1:${apiPort}`,
    },
  },
});
