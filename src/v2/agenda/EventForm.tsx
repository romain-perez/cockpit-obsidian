// Form of an appointment or an exam, in a dialog: every field of the agenda note.
import { useEffect, useRef, useState, type FormEvent } from "react";
import type { CalendarData } from "../../../shared/types.ts";
import type { QuickEvent } from "../../../shared/quick-add.ts";
import { post } from "../../api.ts";
import { useConfig } from "../../config.tsx";
import { addDaysIso } from "../../utils.ts";

export const emptyEvent = (date: string, title = ""): QuickEvent => ({
  type: "appointment",
  title,
  date,
  start: "",
  end: "",
  endDate: "",
  place: "",
  module: "",
  note: "",
});

interface Props {
  /** Values to start from. */
  initial: QuickEvent;
  /** Row being edited; null: a new event. */
  id: string | null;
  modules: CalendarData["modules"];
  onSaved: (date: string) => void;
  onClose: () => void;
}

export function EventForm({ initial, id, modules, onSaved, onClose }: Props) {
  const { agendaFile } = useConfig();
  const [form, setForm] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const exam = form.type === "exam";
  const multiDay = !exam && form.endDate !== "";
  const change = (values: Partial<QuickEvent>) => setForm((f) => ({ ...f, ...values }));

  useEffect(() => {
    const element = dialog.current;
    if (element && !element.open) element.showModal();
  }, []);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const sent = { ...form, endDate: exam ? "" : form.endDate, module: exam ? form.module : "" };
    try {
      const response = await (id ? post("/api/agenda/update", { id, ...sent }) : post("/api/agenda", sent));
      if (response.ok) return onSaved(form.date);
      setError(await response.text());
    } catch {
      setError("Le Cockpit ne répond pas : rien n'est enregistré.");
    }
    setSaving(false);
  };

  return (
    <dialog ref={dialog} className="dialog" onClose={onClose} onClick={(e) => e.target === dialog.current && dialog.current.close()}>
      <form onSubmit={submit}>
        <h2>{id ? "Modifier" : "Ajouter"}</h2>
        <div className="segment" role="radiogroup" aria-label="Type">
          {(["appointment", "exam"] as const).map((type) => (
            <button type="button" key={type} role="radio" aria-checked={form.type === type} onClick={() => change({ type })}>
              {type === "appointment" ? "Rendez-vous" : "Examen"}
            </button>
          ))}
        </div>
        <label>
          Titre
          <input
            required
            autoFocus
            maxLength={80}
            value={form.title}
            onChange={(e) => change({ title: e.target.value })}
            placeholder={exam ? "Test 2, examen final" : "Dentiste, réunion"}
          />
        </label>
        <div className="fields">
          <label>
            Date
            <input type="date" required value={form.date} onChange={(e) => change({ date: e.target.value })} />
          </label>
          <label>
            {multiDay ? "Début, le premier jour" : "Début"}
            <input type="time" value={form.start} onChange={(e) => change({ start: e.target.value })} />
          </label>
          <label>
            {multiDay ? "Fin, le dernier jour" : "Fin"}
            <input type="time" value={form.end} onChange={(e) => change({ end: e.target.value })} />
          </label>
        </div>
        {!exam && (
          <div className="fields">
            <label className="check">
              <input
                type="checkbox"
                checked={multiDay}
                onChange={(e) => change({ endDate: e.target.checked ? addDaysIso(form.date, 1) : "" })}
              />
              Plusieurs jours
            </label>
            {multiDay && (
              <label>
                Jusqu'au
                <input type="date" required min={form.date} value={form.endDate} onChange={(e) => change({ endDate: e.target.value })} />
              </label>
            )}
          </div>
        )}
        {exam && (
          <label>
            Module
            <select value={form.module} onChange={(e) => change({ module: e.target.value })}>
              <option value="">Aucun (maths, anglais)</option>
              {form.module && !modules.some((m) => m.code === form.module) && <option value={form.module}>{form.module}</option>}
              {modules.map((m) => (
                <option key={m.code} value={m.code}>
                  {m.code} · {m.title}
                </option>
              ))}
            </select>
          </label>
        )}
        <label>
          Lieu
          <input maxLength={60} value={form.place} onChange={(e) => change({ place: e.target.value })} placeholder="Facultatif" />
        </label>
        <label>
          Remarque
          <input maxLength={140} value={form.note} onChange={(e) => change({ note: e.target.value })} placeholder="Facultatif" />
        </label>
        {error && (
          <p className="problem" role="alert">
            {error}
          </p>
        )}
        <div className="buttons end">
          <button type="button" className="button" onClick={() => dialog.current?.close()}>
            Fermer
          </button>
          <button type="submit" className="button action" disabled={saving}>
            {id ? "Enregistrer" : "Ajouter"}
          </button>
        </div>
        <p className="muted small">Enregistré dans la note {agendaFile}</p>
      </form>
    </dialog>
  );
}
