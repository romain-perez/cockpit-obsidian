// One line to add an event: "dentiste mardi à 14 h". What was understood is shown before adding.
import { useState, type FormEvent } from "react";
import { parseQuickAdd, type QuickEvent } from "../../../shared/quick-add.ts";
import { post } from "../../api.ts";
import { longDate, parseDate } from "../../utils.ts";
import { hours } from "../format.ts";
import { emptyEvent } from "./EventForm.tsx";

interface Props {
  today: string;
  /** Day used when the text gives none. */
  selected: string;
  onAdded: (event: QuickEvent) => void;
  /** Opens the full form with what is known. */
  onForm: (event: QuickEvent) => void;
}

export function QuickAdd({ today, selected, onAdded, onForm }: Props) {
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const event = text.trim() ? parseQuickAdd(text, today) : null;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    if (!event) {
      onForm(emptyEvent(selected, text.trim().slice(0, 80)));
      setText("");
      return;
    }
    try {
      const response = await post("/api/agenda", event);
      if (!response.ok) return setError(await response.text());
      setText("");
      setError(null);
      onAdded(event);
    } catch {
      setError("Le Cockpit ne répond pas : rien n'est ajouté.");
    }
  };

  return (
    <form className="quick-add" onSubmit={submit}>
      <div>
        <input
          aria-label="Ajouter un événement en une phrase"
          aria-describedby="quick-add-result"
          placeholder="Dentiste mardi à 14 h"
          maxLength={200}
          enterKeyHint="done"
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setError(null);
          }}
        />
        {text.trim() && <button className="button action">{event ? "Ajouter" : "Compléter"}</button>}
      </div>
      <p id="quick-add-result" aria-live="polite" className={error ? "problem" : "muted"}>
        {error ??
          (event
            ? `${event.title}${event.module ? ` (${event.module})` : ""}, ${longDate(parseDate(event.date))}, ${hours(event.start, event.end)}${event.place ? `, ${event.place}` : ""}`
            : text.trim()
              ? "Il manque le jour : Entrée ouvre le formulaire."
              : "")}
      </p>
    </form>
  );
}
