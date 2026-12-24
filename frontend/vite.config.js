import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Конфігурація збирача Vite: плагін React + порт 5173 (дозволений у CORS бекенду)
export default defineConfig({
  plugins: [react()],
  server: { port: 5173, host: "127.0.0.1" },
});
