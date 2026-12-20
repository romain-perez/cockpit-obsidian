// Agenda module: appointments and exams of the agenda note, and the calendar view (courses + exams + appointments).
//   POST /api/agenda                    { date, start, end, type: "appointment"|"exam", title, place, module, note }
//   POST /api/agenda/update             { id, date, start, end, type, title, place, module, note }
//   POST /api/agenda/remove             { id }
//   GET  /api/agenda/calendar?from=&to= courses, exams and appointments over a period (120 days max)
//
// The note is written through safe-write only (store.ts). Row ids are hashed from the row and stored on
// Google Calendar: they must never change (see CONTRIBUTING.md).
// For now the calendar reads the school schedule directly; it goes through the core once school is a module.
import { config } from "../../config.ts";
import { isIsoDate } from "../../core/dates.ts";
import { HttpError, sendJson, sendText } from "../../core/http.ts";
import type { CockpitModule } from "../../core/module.ts";
import { releasePhoneRow } from "../../google/files.ts";
import { syncGoogleSoon } from "../../google/sync.ts";
import { buildCalendar } from "./calendar.ts";
import { addEvent, removeEvent, updateEvent } from "./store.ts";

export const agendaModule: CockpitModule = {
  manifest: {
    id: "agenda",
    name: "Agenda",
    version: "1.0.0",
    icon: "week",
    description: "Rendez-vous, examens et calendrier des cours.",
  },
  registerRoutes(router) {
    router.post("", async ({ res, body }) => {
      const result = await addEvent(await body());
      if (!result.ok) throw new HttpError(result.duplicate ? 409 : 400, result.error);
      syncGoogleSoon();
      sendText(res, 201);
    });
    router.post("/update", async ({ res, body }) => {
      const { id, ...fields } = await body();
      const result = await updateEvent(id, fields);
      if (!result.ok) throw new HttpError("notFound" in result ? 404 : result.duplicate ? 409 : 400, result.error);
      if (config().google.enabled) await releasePhoneRow(String(id));
      syncGoogleSoon();
      sendText(res, 200);
    });
    router.post("/remove", async ({ res, body }) => {
      const removed = await removeEvent((await body()).id);
      if (removed) syncGoogleSoon();
      sendText(res, removed ? 204 : 404);
    });
    router.get("/calendar", ({ url, res }) => {
      const from = url.searchParams.get("from") ?? "",
        to = url.searchParams.get("to") ?? "";
      if (!isIsoDate(from) || !isIsoDate(to)) throw new HttpError(400, "from et to au format AAAA-MM-JJ");
      sendJson(res, buildCalendar(from, to));
    });
  },
};
