import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import ttsHandler from "./api/tts.js";

function localTtsPlugin() {
  return {
    name: "local-rts-tts",
    configureServer(server) {
      server.middlewares.use("/api/tts", (req, res) => {
        ttsHandler(req, res);
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), localTtsPlugin()],
});
