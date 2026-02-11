import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";
import fs from "node:fs";

export default defineConfig({
  plugins: [vue()],
  server: {
    host: true,
    port: 5178,
    allowedHosts: ["ireland-sebaceous-rylan.ngrok-free.dev"],
    https: {
      key: fs.readFileSync("192.168.40.58+2-key.pem"),
      cert: fs.readFileSync("192.168.40.58+2.pem"),
    },
  },
});
