import { describe, expect, it } from "vitest";

import worker from "./index";

const HTML = "<!doctype html><title>Vila Noel do Bem</title>";

function fakeAssets(calls: string[]) {
  return {
    fetch: async (request: Request) => {
      const path = new URL(request.url).pathname;
      calls.push(path);
      const markdown = path === "/index.md";
      return new Response(markdown ? "# Vila Noel do Bem" : HTML, {
        headers: { "Content-Type": markdown ? "text/markdown" : "text/html" },
      });
    },
  };
}

const env = (calls: string[]) => ({ ASSETS: fakeAssets(calls) }) as never;
type WorkerRequest = Parameters<typeof worker.fetch>[0];
const request = (url: string, init?: RequestInit) => new Request(url, init) as unknown as WorkerRequest;

describe("site worker discovery", () => {
  it("serves the Markdown representation when the client asks for it", async () => {
    const calls: string[] = [];
    const response = await worker.fetch(
      request("https://www.vilanoeldobem.com.br/", { headers: { Accept: "text/markdown" } }),
      env(calls),
    );

    expect(response.headers.get("Content-Type")).toBe("text/markdown; charset=utf-8");
    expect(await response.text()).toBe("# Vila Noel do Bem");
    expect(calls).toEqual(["/index.md"]);
  });

  it("keeps HTML as the default", async () => {
    const calls: string[] = [];
    const response = await worker.fetch(
      request("https://www.vilanoeldobem.com.br/", { headers: { Accept: "text/html" } }),
      env(calls),
    );

    expect(response.headers.get("Content-Type")).toBe("text/html");
    expect(await response.text()).toBe(HTML);
    expect(calls).toEqual(["/"]);
  });

  it("redirects the apex host before serving assets", async () => {
    const calls: string[] = [];
    const response = await worker.fetch(request("https://vilanoeldobem.com.br/robots.txt"), env(calls));

    expect(response.status).toBe(301);
    expect(response.headers.get("Location")).toBe("https://www.vilanoeldobem.com.br/robots.txt");
    expect(calls).toEqual([]);
  });

  it("does not negotiate Markdown for the 404 page", async () => {
    const calls: string[] = [];
    await worker.fetch(
      request("https://www.vilanoeldobem.com.br/404.html", { headers: { Accept: "text/markdown" } }),
      env(calls),
    );

    expect(calls).toEqual(["/404.html"]);
  });
});
