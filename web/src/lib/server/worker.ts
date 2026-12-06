import { AsyncLocalStorage } from "node:async_hooks";
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { Sandbox } from "@vercel/sandbox";
import { cookies } from "next/headers";

export const workspace = new AsyncLocalStorage<string>();
const signature = (key: string, ...parts: string[]) =>
  createHmac("sha256", key).update(JSON.stringify(parts)).digest("hex");

async function workerOrigin() {
  if (cached && cached.until > Date.now()) return cached.origin;
  const sandbox = await Sandbox.get({ name: "cueline-media", resume: true });
  if (sandbox.snapshotExpiration !== 0) {
    await sandbox.update({ snapshotExpiration: 0, keepLastSnapshots: { count: 1, expiration: 0 } });
  }
  const origin = sandbox.domain(3000);
  const start = await sandbox.runCommand("bash", ["-lc",
    "cd /vercel/app/web && mountpoint -q /mnt/media && test -n \"$CUELINE_WORKER_KEY\" && " +
    "flock -o /tmp/cueline-start.lock bash -c 'if ! curl -fsS http://localhost:3000/ >/dev/null; then " +
    "nohup npm start -- --hostname 0.0.0.0 --port 3000 >/tmp/cueline-server.log 2>&1 </dev/null 9>&- & " +
    "for i in {1..60}; do curl -fsS http://localhost:3000/ >/dev/null && exit 0; sleep 0.25; done; exit 1; fi' 9>/dev/null"
  ]);
  if (start.exitCode !== 0) throw new Error("Media worker did not start");
  cached = { origin, until: Math.min(Date.now() + 30000, (sandbox.expiresAt?.getTime() ?? Date.now()) - 5000) };
  return origin;
}
let cached: { origin: string; until: number } | undefined;

export async function workerUrl(method: string, path: string) {
  const key = process.env.CUELINE_GATEWAY_KEY;
  if (!key) throw new Error("Media worker is not configured");
  const jar = await cookies();
  let session = jar.get("__Host-cueline")?.value;
  if (!session || !/^[a-f0-9]{64}$/.test(session)) {
    session = randomBytes(32).toString("hex");
    jar.set("__Host-cueline", session, { httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: 31536000 });
  }
  const owner = signature(key, "workspace", session);
  const expires = String(Date.now() + 15 * 60000);
  const url = new URL(path, await workerOrigin());
  url.search = new URLSearchParams({ owner, expires, sig: signature(key, method, path, owner, expires) }).toString();
  return url;
}

export function authorizedWorkspace(request: Request, key: string) {
  const url = new URL(request.url);
  const owner = url.searchParams.get("owner") ?? "";
  const expires = url.searchParams.get("expires") ?? "";
  const sig = url.searchParams.get("sig") ?? "";
  if (!/^[a-f0-9]{64}$/.test(owner) || !/^[a-f0-9]{64}$/.test(sig) || !/^\d{13}$/.test(expires) || Number(expires) <= Date.now()) return null;
  const expected = signature(key, request.method, url.pathname, owner, expires);
  return timingSafeEqual(Buffer.from(sig), Buffer.from(expected)) ? owner : null;
}

export async function forward(request: Request) {
  const path = new URL(request.url).pathname;
  const url = await workerUrl(request.method, path);
  if (request.method === "GET" && (/\/media\//.test(path) || path.endsWith("/render"))) {
    return new Response(null, { status: 307, headers: { Location: url.href, "Cache-Control": "private, no-store" } });
  }
  const headers = new Headers();
  for (const name of ["content-type", "x-file-name", "range"]) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }
  const init: RequestInit & { duplex: "half" } = { method: request.method, headers, body: request.body, duplex: "half", cache: "no-store", redirect: "error" };
  const upstream = await fetch(url, init);
  const responseHeaders = new Headers(upstream.headers);
  responseHeaders.delete("content-encoding");
  responseHeaders.delete("content-length");
  responseHeaders.set("Cache-Control", "private, no-store");
  if (upstream.ok && request.method === "GET" && path === "/api/projects" && cached && cached.until - Date.now() > 5000) {
    const target = new URL(url);
    const owner = target.searchParams.get("owner")!;
    const expires = target.searchParams.get("expires")!;
    target.searchParams.set("sig", signature(process.env.CUELINE_GATEWAY_KEY!, "POST", path, owner, expires));
    responseHeaders.set("x-cueline-upload", target.href);
    responseHeaders.set("x-cueline-upload-ttl", String(cached.until - Date.now()));
  }
  return new Response(upstream.body, { status: upstream.status, headers: responseHeaders });
}
