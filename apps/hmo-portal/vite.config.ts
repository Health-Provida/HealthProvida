import path from "node:path";
import { createRequire } from "node:module";
import { existsSync, readFileSync } from "node:fs";
import { loadEnv } from "vite";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "../..");
const login = path.join(root, ".env.hmo-test");
const demoId = existsSync(login)
  ? readFileSync(login, "utf8").match(/^ID=([a-f0-9-]+)/m)?.[1]
  : null;

export default defineConfig({
  base: "/hmo/",
  envDir: path.resolve(__dirname, "../.."),
  plugins: [
    react(),
    tailwindcss(),
    {
      name: "local-hmo-demo",
      apply: "serve",
      config() {
        return {
          define: {
            "import.meta.env.VITE_HMO_DEMO_ID": JSON.stringify(demoId ?? ""),
          },
        };
      },
      configureServer(server) {
        if (!demoId) return;
        const demo = createRequire(import.meta.url)(
          path.join(root, "scripts/hmo-demo.cjs"),
        );
        server.middlewares.use(
          "/hmo/__demo",
          demo(demoId, loadEnv("development", root, "VITE_")),
        );
      },
    },
  ],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  server: {
    port: 5178,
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
