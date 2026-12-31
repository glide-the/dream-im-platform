// [Input] Two owned loopback listeners and synthetic Provider credentials.
// [Output] Provider routing, catalog, proxy refusal, NO_PROXY and cancellation regressions.
// [Pos] Network contract without live third-party calls, database writes or global proxy mutation.
import { once } from "node:events";
import { createServer, type Server } from "node:http";
import { connect, type AddressInfo } from "node:net";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fetchProviderModelCatalog } from "./admin/provider-discovery";
import { probeProviderReachability } from "./admin/provider-reachability";
import { resolveServerFetch, serverFetch, serverProxyEnvironment } from "./server-egress";

async function listen(server: Server) {
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  return (server.address() as AddressInfo).port;
}

beforeEach(() => {
  for (const key of ["HTTP_PROXY", "HTTPS_PROXY", "NO_PROXY", "http_proxy", "https_proxy", "no_proxy"]) vi.stubEnv(key, undefined);
});
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

describe("Admin server egress", () => {
  it("keeps unconfigured callers on their own fetch and ignores the retired model override", async () => {
    vi.stubEnv("MODEL_EGRESS_PROXY_URL", "http://127.0.0.1:1");
    const fetcher = vi.fn().mockResolvedValue(new Response("ok"));
    vi.stubGlobal("fetch", fetcher);
    const options = { method: "POST", body: "original body" };
    await serverFetch("https://upstream.invalid", options);
    expect(fetcher).toHaveBeenCalledWith("https://upstream.invalid", options);
  });

  it("normalizes private HTTP proxies for Git without inheriting unrelated variables", () => {
    vi.stubEnv("HTTP_PROXY", "http://10.10.2.8:8080");
    vi.stubEnv("HTTPS_PROXY", "http://10.10.2.9:8081");
    vi.stubEnv("https_proxy", "http://10.10.2.8:8080");
    vi.stubEnv("NO_PROXY", "localhost,127.0.0.1");
    vi.stubEnv("ADMIN_SESSION_SECRET", "private");
    expect(serverProxyEnvironment()).toEqual({
      http_proxy: "http://10.10.2.8:8080/", https_proxy: "http://10.10.2.8:8080/", no_proxy: "localhost,127.0.0.1",
    });
  });

  it.each(["http://private@proxy.invalid:8080", "http://proxy.invalid/path", "socks5://proxy.invalid:1234"])(
    "rejects invalid proxy configuration before dispatch without echoing it (%#)", async url => {
      vi.stubEnv("HTTPS_PROXY", url);
      const fetcher = vi.fn();
      vi.stubGlobal("fetch", fetcher);
      await expect(serverFetch("https://upstream.invalid")).rejects.toMatchObject({
        code: "SERVER_PROXY_INVALID", status: 503, message: "服务器出口代理配置无效，请联系运维检查",
      });
      expect(fetcher).not.toHaveBeenCalled();
    },
  );

  it("rejects cancellation before configuration or dispatch", async () => {
    vi.stubEnv("HTTP_PROXY", "invalid");
    const controller = new AbortController();
    controller.abort();
    await expect(resolveServerFetch(controller.signal)).rejects.toMatchObject({ name: "AbortError" });
  });

  it("routes reachability and model sync through CONNECT, bypasses explicit peers and never retries directly", async () => {
    const reads: string[] = [];
    const upstream = createServer((req, res) => {
      reads.push(req.url!);
      res.writeHead(200, { "content-type": "application/json", connection: "close" });
      res.end(JSON.stringify({ data: [{ id: "sample" }] }));
    });
    const proxy = createServer();
    const targets: string[] = [];
    let refuse = false;
    try {
      const port = await listen(upstream);
      const peer = "127.0.0.1:" + port;
      proxy.on("connect", (req, socket, head) => {
        targets.push(req.url!);
        if (refuse || req.url !== peer) {
          socket.end("HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n");
          return;
        }
        const upstreamSocket = connect(port, "127.0.0.1", () => {
          socket.write("HTTP/1.1 200 Connection Established\r\n\r\n");
          if (head.length) upstreamSocket.write(head);
          socket.pipe(upstreamSocket).pipe(socket);
        });
        socket.on("error", () => upstreamSocket.destroy());
        upstreamSocket.on("error", () => socket.destroy());
      });
      const proxyUrl = "http://127.0.0.1:" + await listen(proxy);
      vi.stubEnv("HTTP_PROXY", proxyUrl);
      vi.stubEnv("HTTPS_PROXY", proxyUrl);
      vi.stubEnv("AI_PROVIDER_ALLOW_INSECURE_LOCALHOST", "true");
      const baseUrl = "http://" + peer + "/v1";
      expect(await probeProviderReachability({ baseUrl, protocol: "openai" })).toMatchObject({ httpStatus: 200 });
      const catalog = await fetchProviderModelCatalog({
        protocol: "openai", base_url: baseUrl, config: {}, timeout_ms: 2_000,
      }, "synthetic");
      expect(catalog.models.map(m => m.id)).toEqual(["sample"]);
      expect(targets).toEqual([peer, peer]);
      expect(reads).toEqual(["/v1", "/v1/models"]);
      refuse = true;
      await expect(serverFetch(baseUrl)).rejects.toThrow();
      await expect(serverFetch("https://catalog.invalid/api.json")).rejects.toThrow();
      expect(targets).toEqual([peer, peer, peer, "catalog.invalid:443"]);
      expect(reads).toHaveLength(2);
      vi.stubEnv("NO_PROXY", "127.0.0.1");
      expect((await serverFetch(baseUrl)).status).toBe(200);
      expect(reads).toHaveLength(3);
      expect(targets).toHaveLength(4);
    } finally {
      proxy.closeAllConnections(); upstream.closeAllConnections();
      proxy.close(); upstream.close();
    }
  });
});
