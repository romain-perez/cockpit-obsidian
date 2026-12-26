// Small HTTP helpers shared by the core and the modules (no framework, Node's http only).
import type { IncomingMessage, ServerResponse } from "node:http";
import { config } from "../config.ts";

export const MAX_BODY_BYTES = 10_000;

/** An error answered as is: status code + French message for the interface. */
export class HttpError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

/** Only the Cockpit page can ask for actions (another website open in the browser is refused). */
export const originAllowed = (req: IncomingMessage): boolean =>
  !req.headers.origin || config().server.allowedOrigins.includes(req.headers.origin);

/**
 * The page must have been asked for under a known name. Without this, a website could point its own name at this
 * computer (DNS rebinding) and read the Cockpit, conversation with Jarvis included.
 */
export const hostAllowed = (req: IncomingMessage): boolean =>
  config().server.allowedOrigins.some((origin) => new URL(origin).host === (req.headers.host ?? "").toLowerCase());

/** JSON object of a POST body (10 kB max); anything else is a 400. */
export function readBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    let body = "";
    req.on("data", (chunk) => {
      body += chunk;
      if (body.length > MAX_BODY_BYTES) req.destroy(new Error("corps de requête trop gros"));
    });
    req.on("end", () => {
      try {
        const value = JSON.parse(body || "{}");
        resolve(typeof value === "object" && value ? value : {});
      } catch {
        reject(new HttpError(400, "JSON invalide"));
      }
    });
    req.on("error", reject);
  });
}

/** Raw body (a recording), refused with a 413 beyond `maxBytes`. */
export async function readBytes(req: IncomingMessage, maxBytes: number): Promise<Uint8Array<ArrayBuffer>> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req as AsyncIterable<Buffer>) {
    size += chunk.length;
    if (size > maxBytes) throw new HttpError(413, "Enregistrement trop long.");
    chunks.push(chunk);
  }
  return new Uint8Array(Buffer.concat(chunks));
}

export function sendJson(res: ServerResponse, data: unknown): void {
  res.writeHead(200, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
  res.end(JSON.stringify(data));
}

export function sendText(res: ServerResponse, status: number, text = ""): void {
  res.writeHead(status, text ? { "content-type": "text/plain; charset=utf-8" } : {});
  res.end(text);
}

export function redirect(res: ServerResponse, location: string): void {
  res.writeHead(302, { location });
  res.end();
}
