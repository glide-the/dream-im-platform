// [Input] Production Provider registry with controlled Refine permissions and a styled loopback server.
// [Output] Text and image Provider access, narrow layout and absence of legacy proxy controls and requests.
// [Pos] Provider-free component checks for server-managed egress.
import { expect, test } from "@playwright/test";
import { createServer, type Server } from "node:http";
import { createRequire } from "node:module";
import { readFile } from "node:fs/promises";
import type { AddressInfo } from "node:net";
import { resolve } from "node:path";
import postcss, { type AcceptedPlugin } from "postcss";
import tailwind from "@tailwindcss/postcss";

let server: Server;
let origin: string;
test.beforeAll(async () => {
  const require = createRequire(import.meta.resolve("vitest/package.json"));
  const viteRequire = createRequire(require.resolve("vite/package.json"));
  const esbuild: { build(options: unknown): Promise<{ outputFiles: Array<{ text: string }> }> } = viteRequire("esbuild");
  const bundle = await esbuild.build({
    stdin: { contents: `import React from "react"; import { createRoot } from "react-dom/client";
      import Registry from ${JSON.stringify(resolve("app/components/admin/AIProviderRegistry.tsx"))};
      createRoot(document.getElementById("root")).render(React.createElement(Registry, { imageOnly: location.pathname === "/image-models" }));`, resolveDir: process.cwd(), loader: "tsx" },
    bundle: true, write: false, platform: "browser", format: "iife", jsx: "automatic", logLevel: "silent",
    define: { "process.env.NODE_ENV": '"production"', "process.env": "{}" },
    plugins: [{ name: "refine-boundary", setup(build: {
      onResolve(options: { filter: RegExp }, callback: (args: { path: string }) => { path: string; namespace: string }): void;
      onLoad(options: { filter: RegExp; namespace: string }, callback: (args: { path: string }) => { contents: string; loader: string; resolveDir: string }): void;
    }) {
      build.onResolve({ filter: /^(@refinedev\/core|next\/navigation|next\/link)$/ }, ({ path }) => ({ path, namespace: "fixture" }));
      build.onLoad({ filter: /.*/, namespace: "fixture" }, ({ path }) => ({ loader: "js", resolveDir: process.cwd(), contents:
        path === "next/link" ? 'import React from "react"; export default function Link({href, children, ...props}) { return React.createElement("a", {...props, href}, children); }' :
        path === "next/navigation" ? 'export function useRouter() { return {push: () => {}}; }' :
        'export function useCan() { return {data: {can: !location.search.includes("readonly")}}; } export function useList() { return {result: {data: [],total:0}, query: {isLoading:false,error:null,refetch:async()=>{}}}; }',
      }));
    } }],
  });
  // Installed plugin and app use compatible PostCSS 8 runtimes with separate declaration versions.
  const css = await postcss([tailwind() as unknown as AcceptedPlugin]).process(await readFile("app/globals.css", "utf8"), { from: resolve("app/globals.css") });
  server = createServer((request, response) => {
    if (request.url === "/fixture.js") { response.writeHead(200, { "content-type": "application/javascript" }); response.end(bundle.outputFiles[0].text); }
    else if (request.url === "/fixture.css") { response.writeHead(200, { "content-type": "text/css" }); response.end(css.css); }
    else { response.writeHead(200, { "content-type": "text/html" }); response.end('<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="/fixture.css"></head><body><main style="max-width:1200px;margin:auto;padding:16px"><div id="root"></div></main><script src="/fixture.js"></script></body></html>'); }
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
test.afterAll(async () => { server?.closeAllConnections(); if (server) await new Promise<void>((done) => server.close(() => done())); });

for (const width of [1440, 390]) {
  for (const center of ["models", "image-models"]) {
    test(`${center} keeps Provider access without a proxy switch at ${width}px`, async ({ page }, info) => {
      const diagnostics: string[] = [];
      const policyRequests: string[] = [];
      page.on("pageerror", (error) => diagnostics.push(error.message));
      page.on("console", (message) => { if (message.type() === "error") diagnostics.push(message.text()); });
      page.on("requestfailed", (request) => diagnostics.push(request.failure()?.errorText ?? "request failed"));
      page.on("request", (request) => {
        if (new URL(request.url()).pathname === "/api/admin/model-egress") policyRequests.push(request.method());
      });
      await page.setViewportSize({ width, height: 1000 });
      for (const readonly of [false, true]) {
        await page.goto(`${origin}/${center}${readonly ? "?readonly" : ""}`);
        await expect(page.getByRole("heading", { name: "供应商", exact: true })).toBeVisible();
        const create = page.getByRole("link", { name: /添加 Provider/ });
        if (readonly) {
          await expect(create).toHaveCount(0);
        } else {
          await expect(create).toHaveAttribute("href", `/admin/${center}/providers/new`);
        }
        await expect(page.getByText("本机 Docker NAT 代理", { exact: true })).toHaveCount(0);
        await expect(page.getByRole("switch", { name: /代理/ })).toHaveCount(0);
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
        await page.screenshot({ path: info.outputPath(`${center}-${width}-${readonly ? "readonly" : "create"}.png`), fullPage: true });
      }
      expect(policyRequests).toEqual([]);
      expect(diagnostics).toEqual([]);
    });
  }
}
