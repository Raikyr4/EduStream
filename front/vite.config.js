import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { resolve } from "node:path";
// Two pages: index.html (Cliente EduStream, served by the streaming server) and
// transmissor.html (served by the professor's local EduStream Transmissor).
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: { "@": resolve(__dirname, "src") },
  },
  build: {
    rollupOptions: {
      input: {
        main: resolve(__dirname, "index.html"),
        transmissor: resolve(__dirname, "transmissor.html"),
      },
    },
  },
  server: {
    proxy: {
      "/api": { target: "http://127.0.0.1:8080" },
      "/media": { target: "http://127.0.0.1:8080" },
      "/local": { target: "http://127.0.0.1:8090" },
    },
  },
});
