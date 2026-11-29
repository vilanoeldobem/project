const MARKDOWN_TYPE = "text/markdown; charset=utf-8";

/** True only when the client explicitly accepts a text/markdown representation. */
export function wantsMarkdown(accept: string | null): boolean {
  if (accept === null) return false;
  return accept.split(",").some((entry) => {
    const [mediaType, ...params] = entry.trim().toLowerCase().split(";");
    if (mediaType?.trim() !== "text/markdown") return false;
    const quality = params.map((part) => part.trim()).find((part) => part.startsWith("q="));
    if (quality === undefined) return true;
    const value = Number.parseFloat(quality.slice(2));
    return Number.isFinite(value) && value > 0;
  });
}

/** Replaces the asset's body-describing headers with the negotiated Markdown ones. */
export function markdownResponse(asset: Response): Response {
  const headers = new Headers(asset.headers);
  headers.set("Content-Type", MARKDOWN_TYPE);
  headers.set("Content-Language", "pt-BR");
  headers.set("Vary", headers.get("Vary") ? `${headers.get("Vary")}, Accept` : "Accept");
  headers.set("Cache-Control", "no-store");
  return new Response(asset.body, { status: 200, headers });
}
