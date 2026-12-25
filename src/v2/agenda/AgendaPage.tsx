// Agenda: month, events of the chosen day, quick add, full form. Same data and routes as the current calendar.
import { useCallback, useEffect, useMemo, useState } from "react";
import type { AgendaEvent, CalendarData, CalendarDay } from "../../../shared/types.ts";
import type { QuickEvent } from "../../../shared/quick-add.ts";
import { forcedDate, useApi } from "../../api.ts";
import { GooglePanel } from "../../components/Google.tsx";
import { Icon } from "../../components/Icon.tsx";
import { useConfig } from "../../config.tsx";
import { longDate, MONTHS, parseDate, periodLabel, toIsoDate, weekdayName } from "../../utils.ts";
import { capital, hour, hours } from "../format.ts";
import { Shadow } from "../Shadow.tsx";
import { postNow, useUndo } from "../undo.tsx";
import { emptyEvent, EventForm } from "./EventForm.tsx";
import { QuickAdd } from "./QuickAdd.tsx";
import { eventsOfDay, monthDays, type Upcoming } from "./upcoming.ts";

const WEEKDAYS = ["lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche"];
const SHOWN_ITEMS = 3;

const monthOf = (iso: string) => {
  const date = parseDate(iso);
  return { year: date.getFullYear(), month: date.getMonth() };
};

export function AgendaPage({ date, add }: { date: string | null; add: boolean }) {
  const { google, agendaReminders } = useConfig();
  const today = forcedDate ?? toIsoDate(new Date());
  const [selected, setSelected] = useState(date ?? today);
  const [cursor, setCursor] = useState(() => monthOf(date ?? today));
  const [form, setForm] = useState<{ event: QuickEvent; id: string | null } | null>(
    add ? { event: emptyEvent(date ?? today), id: null } : null,
  );
  const [problem, setProblem] = useState<string | null>(null);
  const { defer, isPending } = useUndo();

  const cells = useMemo(() => monthDays(cursor.year, cursor.month).map(toIsoDate), [cursor]);
  const { data, error, reload } = useApi<CalendarData>(`/api/agenda/calendar?from=${cells[0]}&to=${cells.at(-1)}`);

  const goTo = useCallback((iso: string) => {
    setSelected(iso);
    setCursor(monthOf(iso));
  }, []);
  // Another link of the page was followed (#agenda/2027-01-04)
  useEffect(() => {
    if (date) goTo(date);
  }, [date, goTo]);

  /** Without the events being removed ("Annuler" still possible). */
  const days = useMemo(() => {
    const kept = (day: CalendarDay): CalendarDay => ({
      ...day,
      exams: day.exams.filter((x) => !x.agendaId || !isPending(`event-${x.agendaId}`)),
      events: day.events.filter((x) => !isPending(`event-${x.id}`)),
    });
    return new Map((data?.days ?? []).map((d) => [d.date, kept(d)]));
  }, [data, isPending]);
  const day = days.get(selected);

  const changeMonth = (step: number) => {
    const first = new Date(cursor.year, cursor.month + step, 1);
    setCursor({ year: first.getFullYear(), month: first.getMonth() });
  };
  const edit = ({ id, color: _color, ...event }: AgendaEvent) => setForm({ event, id });
  const closeForm = () => {
    setForm(null);
    if (location.hash.endsWith("/add")) history.replaceState(null, "", `${location.pathname}${location.search}#agenda`);
  };
  const remove = (event: AgendaEvent) =>
    defer({
      id: `event-${event.id}`,
      label: `« ${event.title} » supprimé`,
      commit: async () => {
        const ok = await postNow("/api/agenda/remove", { id: event.id });
        setProblem(ok ? null : `« ${event.title} » n'a pas pu être supprimé.`);
        await reload();
      },
    });

  return (
    <main className="agenda">
      <header className="agenda-head">
        <a className="button back" href="#apps" aria-label="Retour aux applis">
          <Icon name="left" size={20} />
          <span>Applis</span>
        </a>
        <h1>Agenda</h1>
        <button className="button action" onClick={() => setForm({ event: emptyEvent(selected), id: null })}>
          Ajouter
        </button>
      </header>

      <QuickAdd
        today={today}
        selected={selected}
        onAdded={(event) => {
          goTo(event.date);
          reload();
        }}
        onForm={(event) => setForm({ event, id: null })}
      />

      <div className="agenda-body">
        <section className="tile month" aria-label="Mois">
          <header>
            <h2>
              {capital(MONTHS[cursor.month])} {cursor.year}
            </h2>
            <button className="button" onClick={() => changeMonth(-1)} aria-label="Mois précédent">
              <Icon name="left" size={18} />
            </button>
            <button className="button to-today" onClick={() => goTo(today)}>
              Aujourd'hui
            </button>
            <button className="button" onClick={() => changeMonth(1)} aria-label="Mois suivant">
              <Icon name="right" size={18} />
            </button>
          </header>
          <div className="weekdays" aria-hidden="true">
            {WEEKDAYS.map((name) => (
              <span key={name}>
                {name.charAt(0)}
                <i>{name.slice(1, 3)}</i>
              </span>
            ))}
          </div>
          <div className="month-days">
            {cells.map((iso) => (
              <DayCell
                key={iso}
                iso={iso}
                day={days.get(iso)}
                outside={parseDate(iso).getMonth() !== cursor.month}
                today={iso === today}
                selected={iso === selected}
                onSelect={() => setSelected(iso)}
                onAdd={() => {
                  setSelected(iso);
                  setForm({ event: emptyEvent(iso), id: null });
                }}
              />
            ))}
          </div>
          {error && <p className="problem">Agenda illisible : {error}</p>}
        </section>

        <div className="agenda-side">
          {problem && (
            <p className="problem" role="alert">
              {problem}
            </p>
          )}
          <DayDetail
            iso={selected}
            day={day}
            onEdit={edit}
            onRemove={remove}
            onAdd={() => setForm({ event: emptyEvent(selected), id: null })}
          />
          {agendaReminders.length > 0 && (
            <section className="tile color-accent reminders">
              <h2>Rappels</h2>
              <ul>
                {agendaReminders.map((r) => (
                  <li key={r}>{r}</li>
                ))}
              </ul>
            </section>
          )}
          {google.enabled && (
            <section className="tile color-blue">
              <GooglePanel />
            </section>
          )}
          {data && (
            <a className="more under-tile" href={data.agendaLink}>
              Ouvrir la note Agenda dans Obsidian
            </a>
          )}
        </div>
      </div>

      {form && (
        <EventForm
          key={form.id ?? "new"}
          initial={form.event}
          id={form.id}
          modules={data?.modules ?? []}
          onClose={closeForm}
          onSaved={(iso) => {
            closeForm();
            goTo(iso);
            reload();
          }}
        />
      )}
    </main>
  );
}

interface DayCellProps {
  iso: string;
  day: CalendarDay | undefined;
  outside: boolean;
  today: boolean;
  selected: boolean;
  onSelect: () => void;
  onAdd: () => void;
}

function DayCell({ iso, day, outside, today, selected, onSelect, onAdd }: DayCellProps) {
  const events = day ? eventsOfDay(day) : [];
  const items = [
    ...events.map((x) => ({ key: x.key, kind: x.exam ? "exam" : "event", text: x.title, color: undefined as string | undefined })),
    ...(day?.courses ?? []).map((x) => ({ key: `${x.code}-${x.start}`, kind: "course", text: x.label, color: x.color })),
  ];
  const label = `${longDate(parseDate(iso))}${items.length ? ` : ${items.map((x) => x.text).join(", ")}` : ""}`;
  return (
    <button
      className={`day${outside ? " outside" : ""}${today ? " today" : ""}${selected ? " selected" : ""}`}
      aria-label={label}
      aria-pressed={selected}
      aria-current={today ? "date" : undefined}
      onClick={onSelect}
      onDoubleClick={onAdd}
    >
      <b>{parseDate(iso).getDate()}</b>
      <span className="dots">
        {[...new Set(items.map((x) => x.kind))].map((kind) => (
          <i key={kind} className={kind} />
        ))}
      </span>
      <span className="names">
        {items.slice(0, items.length > SHOWN_ITEMS ? SHOWN_ITEMS - 1 : SHOWN_ITEMS).map((x) => (
          <span key={x.key} className={x.kind} style={x.color ? { borderColor: x.color } : undefined}>
            {x.text}
          </span>
        ))}
        {items.length > SHOWN_ITEMS && <span className="others">{items.length - SHOWN_ITEMS + 1} autres</span>}
      </span>
    </button>
  );
}

function DayDetail({
  iso,
  day,
  onEdit,
  onRemove,
  onAdd,
}: {
  iso: string;
  day: CalendarDay | undefined;
  onEdit: (event: AgendaEvent) => void;
  onRemove: (event: AgendaEvent) => void;
  onAdd: () => void;
}) {
  const date = parseDate(iso);
  const name = `${capital(weekdayName(date))} ${date.getDate()}`;
  const events = day ? eventsOfDay(day) : [];
  return (
    <>
      {events.length === 0 && (
        <section className="tile hero day-events">
          <Shadow />
          <p>{name}</p>
          <h2>Rien de prévu</h2>
          <div className="buttons">
            <button className="button dark" onClick={onAdd}>
              Ajouter ce jour-là
            </button>
          </div>
        </section>
      )}
      {events.map((event, index) => (
        <EventCard key={event.key} name={name} event={event} main={index === 0} onEdit={onEdit} onRemove={onRemove} />
      ))}
      {!!day?.courses.length && (
        <section className="tile color-blue">
          <h2>Cours</h2>
          <ul className="courses">
            {day.courses.map((course) => (
              <li key={course.code + course.start} style={{ borderColor: course.color }}>
                <strong>{course.link ? <a href={course.link}>{course.label}</a> : course.label}</strong>
                <span>
                  {hour(course.start)} à {hour(course.end)}
                </span>
                <small>{[course.room, course.teacher].filter(Boolean).join(" · ")}</small>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

function EventCard({
  name,
  event: item,
  main,
  onEdit,
  onRemove,
}: {
  name: string;
  event: Upcoming;
  main: boolean;
  onEdit: (event: AgendaEvent) => void;
  onRemove: (event: AgendaEvent) => void;
}) {
  const { event } = item;
  const details = [event?.endDate && periodLabel(event.date, event.endDate), item.place, event?.note].filter(Boolean).join(" · ");
  return (
    <section className={`tile day-events${main ? " hero" : ""}`}>
      {main && <Shadow />}
      <p>
        {name}, {hours(item.start, item.end)}
        {item.exam && ", examen"}
      </p>
      <h2>{item.link ? <a href={item.link}>{item.title}</a> : item.title}</h2>
      {details && <p>{details}</p>}
      {event ? (
        <div className="buttons">
          <button className="button dark" onClick={() => onEdit(event)}>
            Modifier
          </button>
          <button className="button dark" onClick={() => onRemove(event)}>
            Supprimer
          </button>
        </div>
      ) : (
        <p className="small">Vient de la note du module</p>
      )}
    </section>
  );
}
