// [Input] Server-owned HTTP(S)_PROXY and NO_PROXY, plus the original outgoing request.
// [Output] A shared dispatcher and a restricted Git environment with the same bypass rules.
// [Pos] Admin server egress. No browser setting, database lookup or direct retry on proxy failure.
import { EnvHttpProxyAgent } from "undici";
import { GatewayError } from "./gateway/errors";

function endpoint(raw: string | undefined) {
  if (!raw?.trim()) return undefined;
  try {
    const url = new URL(raw.trim());
    if (!["http:", "https:"].includes(url.protocol) || url.username || url.password ||
      url.pathname !== "/" || url.search || url.hash) throw new Error();
    return url.href;
  } catch {
    throw new GatewayError("SERVER_PROXY_INVALID", "服务器出口代理配置无效，请联系运维检查", 503, "configuration_error");
  }
}

// Git requires lowercase http_proxy. Do not pass the rest of the service environment.
export function serverProxyEnvironment() {
  const http = endpoint(process.env.http_proxy ?? process.env.HTTP_PROXY);
  const https = endpoint(process.env.https_proxy ?? process.env.HTTPS_PROXY) ?? http;
  return { http_proxy: http, https_proxy: https, no_proxy: process.env.no_proxy ?? process.env.NO_PROXY };
}

let cached: { key: string; agent: EnvHttpProxyAgent } | undefined;

// Validate before Gateway marks an upstream dispatch as attempted.
export async function resolveServerFetch(signal?: AbortSignal | null): Promise<typeof fetch> {
  signal?.throwIfAborted();
  const { http_proxy: httpProxy, https_proxy: httpsProxy, no_proxy: noProxy } = serverProxyEnvironment();
  if (!httpProxy && !httpsProxy) return globalThis.fetch;
  const key = JSON.stringify([httpProxy, httpsProxy, noProxy]);
  if (cached?.key !== key) {
    const previous = cached;
    cached = { key, agent: new EnvHttpProxyAgent({ httpProxy, httpsProxy, noProxy: noProxy ?? "" }) };
    // Drain existing streams before closing the old pool.
    void previous?.agent.close().catch(() => undefined);
  }
  const dispatcher = cached.agent;
  return (input, init) => {
    const options: RequestInit & { dispatcher: EnvHttpProxyAgent } = { ...init, dispatcher };
    return globalThis.fetch(input, options);
  };
}

export const serverFetch: typeof fetch = async (input, init) => {
  const signal = init?.signal ?? (input instanceof Request ? input.signal : undefined);
  return (await resolveServerFetch(signal))(input, init);
};
