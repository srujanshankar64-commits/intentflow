import { ZodError } from "zod";
export class AppError extends Error {
  constructor(public code: string, message: string, public status = 400) { super(message); }
}
export function errorResponse(error: unknown) {
  if (error instanceof ZodError) return Response.json({ version: "1", error: { code: "INVALID_INPUT", message: "Check the request fields and try again." } }, { status: 400 });
  if (error instanceof AppError) return Response.json({ version: "1", error: { code: error.code, message: error.message } }, { status: error.status });
  return Response.json({ version: "1", error: { code: "INTERNAL_ERROR", message: "The request could not be completed. Please try again." } }, { status: 500 });
}
export async function readJson(request: Request): Promise<unknown> {
  if (!request.headers.get("content-type")?.includes("application/json")) throw new AppError("CONTENT_TYPE", "Send application/json.", 415);
  if (Number(request.headers.get("content-length")) > 8192) throw new AppError("BODY_TOO_LARGE", "Request body exceeds 8 KB.", 413);
  const reader = request.body?.getReader();
  if (!reader) throw new AppError("INVALID_JSON", "A JSON body is required.");
  let size = 0;
  const chunks: Uint8Array[] = [];
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > 8192) { await reader.cancel(); throw new AppError("BODY_TOO_LARGE", "Request body exceeds 8 KB.", 413); }
    chunks.push(value);
  }
  const data = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { data.set(chunk, offset); offset += chunk.length; }
  try { return JSON.parse(new TextDecoder().decode(data)); }
  catch { throw new AppError("INVALID_JSON", "The JSON body is invalid."); }
}
