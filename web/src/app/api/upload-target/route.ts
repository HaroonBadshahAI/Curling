import { workerUrl } from "@/lib/server/worker";
export async function POST(request: Request) {
  if (process.env.CUELINE_WORKER_KEY) return new Response(null, { status: 404 });
  const origin = request.headers.get("origin");
  if (origin && new URL(origin).host !== new URL(request.url).host) return new Response(null, { status: 403 });
  const url = process.env.VERCEL ? (await workerUrl("POST", "/api/projects")).href : "/api/projects";
  return Response.json({ url }, { headers: { "Cache-Control": "private, no-store" } });
}
