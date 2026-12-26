// Jarvis module: the conversation with the assistant, the same one as on its other interfaces (config: jarvis).
//   GET  /api/jarvis            state: exchanges, question being answered, approval waited for
//   POST /api/jarvis/ask        { question, spoken? }   spoken: asked out loud, the answer will be read (short, plain)
//   POST /api/jarvis/approve    { id, approved }   answers the approval shown to the user, and no other
//   POST /api/jarvis/reset      new conversation, everywhere
//   POST /api/jarvis/listen     recording → { text }     speech to text, done by Jarvis at home
//   POST /api/jarvis/speak      { text } → audio/wav     text to speech, one or two sentences at a time
import { config } from "../../config.ts";
import { HttpError, readBytes, sendJson } from "../../core/http.ts";
import { callJarvis, requestJarvis } from "../../core/jarvis.ts";
import type { CockpitModule } from "../../core/module.ts";
import type { JarvisState } from "../../../shared/types.ts";
import { readAgenda } from "../agenda/store.ts";
import { buildJarvisState, silentJarvis } from "./state.ts";

const MAX_QUESTION = 4000;
/** About 2 minutes of speech, and what the voice accepts at once: the limits of Jarvis. */
const MAX_RECORDING_BYTES = 4 * 1024 * 1024;
const MAX_SPOKEN_CHARS = 600;
const AUDIO_TYPE = /^audio\/(ogg|webm|mp4|mpeg|wav)$/;
/** Understanding a sentence takes several seconds on a small server. */
const VOICE_TIMEOUT_MS = 90_000;

let last: JarvisState | null = null;
const show = (answer: unknown) => (last = buildJarvisState(answer, readAgenda()));
/** State of the conversation, or the last one known when Jarvis does not answer. */
export async function readJarvis(): Promise<JarvisState> {
  if (!config().jarvis.enabled) throw new HttpError(404, "Jarvis n'est pas configuré.");
  try {
    return show(await callJarvis("/api/state"));
  } catch (e) {
    if (!(e instanceof HttpError)) throw e;
    return silentJarvis(e.message, last);
  }
}

export const jarvisModule: CockpitModule = {
  manifest: {
    id: "jarvis",
    name: "Jarvis",
    version: "1.0.0",
    icon: "personal",
    description: "Conversation avec Jarvis, la même que sur ses autres interfaces.",
  },
  registerRoutes(router) {
    router.get("", async ({ res }) => sendJson(res, await readJarvis()));
    router.post("/ask", async ({ res, body }) => {
      const { question, spoken } = await body();
      if (typeof question !== "string" || !question.trim()) throw new HttpError(400, "Question vide.");
      if (question.length > MAX_QUESTION) throw new HttpError(400, `Question trop longue (${MAX_QUESTION} caractères au plus).`);
      sendJson(res, show(await callJarvis("/api/ask", { question, source: spoken === true ? "voice" : "cockpit" })));
    });
    router.post("/approve", async ({ res, body }) => {
      const { id, approved } = await body();
      if (typeof id !== "string" || typeof approved !== "boolean") throw new HttpError(400, "Réponse invalide.");
      sendJson(res, show(await callJarvis("/api/approve", { id, approved })));
    });
    router.post("/listen", async ({ req, res }) => {
      const contentType = (req.headers["content-type"] ?? "").split(";")[0].trim();
      if (!AUDIO_TYPE.test(contentType)) throw new HttpError(415, "Enregistrement audio attendu.");
      const body = await readBytes(req, MAX_RECORDING_BYTES);
      if (!body.length) throw new HttpError(400, "Enregistrement vide.");
      const answer = (await (await requestJarvis("/api/voice/stt", { body, contentType, timeoutMs: VOICE_TIMEOUT_MS })).json()) as {
        text?: unknown;
      };
      sendJson(res, { text: typeof answer.text === "string" ? answer.text.trim() : "" });
    });
    router.post("/speak", async ({ res, body }) => {
      const { text } = await body();
      if (typeof text !== "string" || !text.trim() || text.length > MAX_SPOKEN_CHARS) throw new HttpError(400, "Texte à lire invalide.");
      const wav = await requestJarvis("/api/voice/tts", { body: JSON.stringify({ text }), timeoutMs: VOICE_TIMEOUT_MS });
      res.writeHead(200, { "content-type": "audio/wav", "cache-control": "no-store" });
      res.end(Buffer.from(await wav.arrayBuffer()));
    });
    router.post("/reset", async ({ res }) => sendJson(res, show(await callJarvis("/api/reset", {}))));
  },
};
