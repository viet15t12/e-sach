import path from "path";
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

const host = process.env.TAURI_DEV_HOST;

/**
 * foliate-js/view.js dynamically imports ./pdf.js which references a non-standard
 * vendor/pdfjs/* glob that breaks Vite's bundler. E-Sách v1 only supports EPUB,
 * so we stub pdf.js out cleanly.
 */
function stubFoliatePdfPlugin(): Plugin {
  const virtualId = "\0foliate-pdf-stub";
  return {
    name: "stub-foliate-pdf",
    enforce: "pre",
    resolveId(source, importer) {
      if (
        (source === "./pdf.js" || source.endsWith("foliate-js/pdf.js")) &&
        (!importer || importer.replace(/\\/g, "/").includes("foliate-js"))
      ) {
        return virtualId;
      }
      return null;
    },
    load(id) {
      if (id === virtualId) {
        return `export const makePDF = async () => { throw new Error("PDF is not supported in E-Sách v1"); };`;
      }
      return null;
    },
  };
}

export default defineConfig({
  plugins: [stubFoliatePdfPlugin(), react(), tailwindcss()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  optimizeDeps: {
    exclude: ["foliate-js"],
    esbuildOptions: {
      target: "esnext",
    },
  },
  build: {
    target: "esnext",
  },
  clearScreen: false,
  server: {
    port: 1420,
    strictPort: true,
    host: host || false,
    hmr: host
      ? {
          protocol: "ws",
          host,
          port: 1421,
        }
      : undefined,
    watch: {
      ignored: ["**/src-tauri/**"],
    },
  },
});

