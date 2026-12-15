/// <reference types="vitest/config" />
import { defineConfig } from "vite";
import preact from "@preact/preset-vite";

// Tauri imposta TAURI_DEV_HOST solo quando serve (per esempio su un telefono).
const host = process.env.TAURI_DEV_HOST;

export default defineConfig({
  plugins: [preact()],
  // Tauri si aspetta una porta fissa: se è occupata meglio fermarsi che cambiarla.
  clearScreen: false,
  server: {
    port: 1420,
    strictPort: true,
    host: host || false,
    watch: { ignored: ["**/src-tauri/**", "**/pipeline/**"] },
  },
  build: {
    // Safari 13 / WebKit di macOS 10.15 è il minimo supportato da Tauri 2.
    target: "safari13",
    outDir: "dist",
  },
  test: {
    include: ["tests/**/*.test.ts", "tests/**/*.test.tsx"],
  },
});
