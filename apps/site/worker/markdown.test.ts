import { describe, expect, it } from "vitest";

import { markdownResponse, wantsMarkdown } from "./markdown";

describe("wantsMarkdown", () => {
  it.each([
    [null, false],
    ["text/html,application/xhtml+xml,*/*;q=0.8", false],
    ["text/markdown", true],
    ["text/markdown; charset=utf-8", true],
    ["TEXT/MARKDOWN;q=0.5", true],
    ["text/markdown;q=0", false],
    ["text/markdown-foo", false],
  ] as const)("negotiates %s as %s", (accept, expected) => {
    expect(wantsMarkdown(accept)).toBe(expected);
  });
});

describe("markdownResponse", () => {
  it("sets the negotiated headers and preserves the body", async () => {
    const response = markdownResponse(
      new Response("# Vila", {
        headers: { "Content-Type": "text/plain", "Cache-Control": "public, max-age=3600" },
      }),
    );

    expect(response.headers.get("Content-Type")).toBe("text/markdown; charset=utf-8");
    expect(response.headers.get("Content-Language")).toBe("pt-BR");
    expect(response.headers.get("Vary")).toBe("Accept");
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(await response.text()).toBe("# Vila");
  });
});
