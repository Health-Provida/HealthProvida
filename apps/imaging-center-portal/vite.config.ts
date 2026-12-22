import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  base: "/imaging-center/",
  envDir: path.resolve(__dirname, "../.."),
  plugins: [
    react(),
    tailwindcss(),
    {
      name: "imaging-static-worker",
      apply: "build",
      enforce: "post",
      generateBundle(_, bundle) {
        const files = [
          "index.html",
          "health-provida-logo.png",
          "radiographer.png",
          "verification.png",
          "favicon.png",
          "icon-192.png",
          "icon-512.png",
          "manifest.webmanifest",
          ...Object.keys(bundle).filter((k) => /^assets\/.+\.(js|css|woff2)$/.test(k)),
        ].map((k) => "/imaging-center/" + k);
        const version = createHash("sha256")
          .update(JSON.stringify(files))
          .digest("hex")
          .slice(0, 16);
        const source = readFileSync(path.join(__dirname, "src/pwa-worker.js"), "utf8")
          .replace("__FILES__", JSON.stringify(files))
          .replace("__VERSION__", JSON.stringify(version));
        this.emitFile({ type: "asset", fileName: "sw.js", source });
      },
    },
  ],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  server: {
    port: 5176,
    strictPort: true,
  },
  build: {
    outDir: "dist",
  },
  css: {
    postcss: {
      plugins: [],
    },
  },
});
