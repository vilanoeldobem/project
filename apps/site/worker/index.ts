/**
 * Vila Noel do Bem website Worker: apex → www redirect, everything else from Static Assets.
 * The main module may only export handlers, so the logic lives in redirect.ts.
 */
import { markdownResponse, wantsMarkdown } from "./markdown";
import { canonicalRedirect } from "./redirect";

interface Env {
  ASSETS: Fetcher;
}

const MARKDOWN_PATHS: Record<string, true> = { "/": true, "/index.html": true };

export default {
  async fetch(request, env): Promise<Response> {
    const url = new URL(request.url);
    const redirect = canonicalRedirect(url);
    if (redirect) return redirect;

    const method = request.method === "HEAD" ? "HEAD" : "GET";
    if ((request.method === "GET" || request.method === "HEAD") && MARKDOWN_PATHS[url.pathname] && wantsMarkdown(request.headers.get("Accept"))) {
      const asset = await env.ASSETS.fetch(new Request(new URL("/index.md", url), { method }));
      if (asset.ok) return markdownResponse(asset);
    }

    return env.ASSETS.fetch(request);
  },
} satisfies ExportedHandler<Env>;
