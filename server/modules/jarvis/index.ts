// Jarvis module: the conversation with the assistant, the same one as on its other interfaces (config: jarvis).
//   GET  /api/jarvis            state: exchanges, question being answered, approval waited for
//   POST /api/jarvis/ask        { question }
//   POST /api/jarvis/approve    { id, approved }   answers the approval shown to the user, and no other
//   POST /api/jarvis/reset      new conversation, everywhere
import { config } from "../../config.ts";
import { HttpError, sendJson } from "../../core/http.ts";
import { callJarvis } from "../../core/jarvis.ts";
import type { CockpitModule } from "../../core/module.ts";
import type { JarvisState } from "../../../shared/types.ts";
import { readAgenda } from "../agenda/store.ts";
import { buildJarvisState, silentJarvis } from "./state.ts";

const MAX_QUESTION = 4000;

export const jarvisModule: CockpitModule = {
  manifest: {
    id: "jarvis",
    name: "Jarvis",
    version: "1.0.0",
    icon: "personal",
    description: "Conversation avec Jarvis, la même que sur ses autres interfaces.",
  },
  registerRoutes(router) {
    let last: JarvisState | null = null;
    const show = (answer: unknown) => (last = buildJarvisState(answer, readAgenda()));
    router.get("", async ({ res }) => {
      if (!config().jarvis.enabled) throw new HttpError(404, "Jarvis n'est pas configuré.");
      try {
        sendJson(res, show(await callJarvis("/api/state")));
      } catch (e) {
        if (!(e instanceof HttpError)) throw e;
        sendJson(res, silentJarvis(e.message, last));
      }
    });
    router.post("/ask", async ({ res, body }) => {
      const { question } = await body();
      if (typeof question !== "string" || !question.trim()) throw new HttpError(400, "Question vide.");
      if (question.length > MAX_QUESTION) throw new HttpError(400, `Question trop longue (${MAX_QUESTION} caractères au plus).`);
      sendJson(res, show(await callJarvis("/api/ask", { question, source: "cockpit" })));
    });
    router.post("/approve", async ({ res, body }) => {
      const { id, approved } = await body();
      if (typeof id !== "string" || typeof approved !== "boolean") throw new HttpError(400, "Réponse invalide.");
      sendJson(res, show(await callJarvis("/api/approve", { id, approved })));
    });
    router.post("/reset", async ({ res }) => sendJson(res, show(await callJarvis("/api/reset", {}))));
  },
};
