import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

import { stagingHeaders, stagingHtml, stagingText } from "../../scripts/staging-pages";

export default defineConfig(({ mode }) => ({
  plugins: [
    react(),
    {
      name: "vila-staging-site",
      apply: (_config, env) => env.mode === "staging",
      transformIndexHtml: { order: "pre", handler: stagingHtml },
      async generateBundle() {
        const publicDir = this.environment.config.publicDir;
        const read = (name: string) => this.fs.readFile(`${publicDir}/${name}`, { encoding: "utf8" });
        this.emitFile({ type: "asset", fileName: "404.html", source: stagingHtml(await read("404.html")) });
        this.emitFile({ type: "asset", fileName: "index.md", source: stagingText(await read("index.md")) });
        this.emitFile({ type: "asset", fileName: "sitemap.xml", source: stagingText(await read("sitemap.xml")) });
        this.emitFile({ type: "asset", fileName: "robots.txt", source: "User-agent: *\nDisallow: /\n" });
        this.emitFile({ type: "asset", fileName: "_headers", source: stagingHeaders() });
      },
    },
  ],
  build: { outDir: mode === "staging" ? ".wrangler/staging-assets" : "dist", target: "es2022", sourcemap: false },
  test: { include: ["src/**/*.test.ts", "worker/**/*.test.ts"], environment: "node" },
}));
