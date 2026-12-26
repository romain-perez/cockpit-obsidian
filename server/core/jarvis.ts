// Access to Jarvis, the assistant (config: jarvis). The token stays on the server: the browser never sees it.
import { readFileSync } from "node:fs";
import { config } from "../config.ts";
import { HttpError } from "./http.ts";

const TIMEOUT_MS = 8000;

interface JarvisRequest {
  /** Nothing: GET. */
  body?: string | Uint8Array<ArrayBuffer>;
  contentType?: string;
  timeoutMs?: number;
}

/** Answer of Jarvis, always a successful one: an HttpError with a French message otherwise. */
export async function requestJarvis(path: string, { body, contentType, timeoutMs = TIMEOUT_MS }: JarvisRequest = {}): Promise<Response> {
  const { enabled, url, tokenFile } = config().jarvis;
  if (!enabled) throw new HttpError(404, "Jarvis n'est pas configuré.");
  let token: string;
  try {
    token = readFileSync(tokenFile, "utf8").trim();
  } catch {
    throw new HttpError(503, "Jeton de Jarvis introuvable.");
  }
  let response: Response;
  try {
    response = await fetch(url + path, {
      method: body === undefined ? "GET" : "POST",
      headers: { "x-jarvis-token": token, "content-type": contentType ?? "application/json" },
      ...(body === undefined ? {} : { body }),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (e) {
    throw new HttpError(503, (e as Error).name === "TimeoutError" ? "Jarvis met trop de temps à répondre." : "Jarvis ne répond pas.");
  }
  if (response.ok) return response;
  // 401 would mean "log in" to a browser: here it is a configuration problem of the Cockpit
  if (response.status === 401) throw new HttpError(503, "Jarvis refuse le jeton du Cockpit.");
  const answer = (await response.json().catch(() => ({}))) as { error?: unknown };
  throw new HttpError(response.status, typeof answer.error === "string" ? answer.error : "Jarvis a répondu par une erreur.");
}

/** The same with JSON both ways. */
export async function callJarvis(path: string, body?: unknown, timeoutMs = TIMEOUT_MS): Promise<unknown> {
  const response = await requestJarvis(path, { ...(body === undefined ? {} : { body: JSON.stringify(body) }), timeoutMs });
  return response.json().catch(() => ({}));
}
