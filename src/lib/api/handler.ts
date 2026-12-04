import "server-only";
import { AppError, errorResponse } from "./errors";
function allowedOrigin(request: Request) {
  const origin = request.headers.get("origin");
  // Next may use an internal localhost URL; Host retains the browser-facing host.
  const own = `${new URL(request.url).protocol}//${request.headers.get("host") ?? new URL(request.url).host}`;
  const extensions = (process.env.EXTENSION_ORIGINS ?? "").split(",").map(s => s.trim()).filter(s => /^chrome-extension:\/\/[a-p]{32}$/.test(s));
  return origin && (origin === own || extensions.includes(origin)) ? origin : null;
}
export function api(handler: (request: Request) => Promise<Response>) {
  return async (request: Request) => {
    let response: Response;
    try {
      if (!["GET", "HEAD", "OPTIONS"].includes(request.method) && request.headers.has("origin") && !allowedOrigin(request)) throw new AppError("ORIGIN_DENIED", "This origin is not allowed.", 403);
      response = await handler(request);
    } catch (error) { response = errorResponse(error); }
    response.headers.set("Cache-Control", "no-store");
    const origin = allowedOrigin(request);
    if (origin) { response.headers.set("Access-Control-Allow-Origin", origin); response.headers.set("Vary", "Origin"); }
    return response;
  };
}
export const preflight = api(async () => new Response(null, { status: 204, headers: {
  "Access-Control-Allow-Methods": "GET, POST, PATCH, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Authorization, Content-Type",
} }));
