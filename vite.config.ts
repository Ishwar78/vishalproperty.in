// vite.config.ts
import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";

export default defineConfig(({ mode }) => {
  // .env.* load (optional use)
  const env = loadEnv(mode, process.cwd(), "");

  const isDev = mode === "development";

  return {
    // Dev server only (ignored in prod build)
    server: isDev
      ? {
          host: "::", // 0.0.0.0 + localhost
          port: 8080,
          proxy: {
            "/api": {
              target: "http://localhost:4000",
              changeOrigin: true,
            },
            "/uploads": {
              target: "http://localhost:4000",
              changeOrigin: true,
            },
          },
        }
      : undefined,

    plugins: [
      react(),
      // NOTE: lovable-tagger removed (ESM-only & not needed in prod)
    ],

    resolve: {
      alias: {
        "@": path.resolve(__dirname, "./src"),
      },
    },

    // Optional: if you host under subpath, set BASE via env
    // base: env.VITE_BASE || "/",

    build: {
      sourcemap: false,
      chunkSizeWarningLimit: 1200, // silence big bundle warning
      rollupOptions: {
        // manualChunks: {}, // add if you want finer code-splitting
      },
    },

    // Make sure Vite doesn’t try to externalize anything weird at config time
    optimizeDeps: {
      exclude: [], // keep empty now that lovable-tagger is gone
    },
  };
});
