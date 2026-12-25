// Home page: the agenda as the main tile, then the tiles in the order chosen in "Organiser".
import { useEffect, useMemo, useState, type DragEvent } from "react";
import { changeTile, moveTile, placeTile, type TilePlacement } from "../../../shared/home-layout.ts";
import type { CalendarData, TodayData } from "../../../shared/types.ts";
import { forcedDate, useApi } from "../../api.ts";
import { Icon } from "../../components/Icon.tsx";
import { useConfig } from "../../config.tsx";
import { addDaysIso, dayOfMonth, parseDate, toIsoDate, weekdayName } from "../../utils.ts";
import { upcomingEvents } from "../agenda/upcoming.ts";
import { capital, dayName, hour } from "../format.ts";
import { agendaLink } from "../routes.ts";
import { AlertBanner } from "../servers/AlertBanner.tsx";
import { Shadow } from "../Shadow.tsx";
import { isPlaceholder, TILES } from "./tiles.tsx";
import { useLayout } from "./useLayout.ts";

const DAYS_AHEAD = 90;

/** Current time, refreshed often enough for a clock showing minutes. */
function useNow(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 5000);
    return () => clearInterval(timer);
  }, []);
  return now;
}

export function HomePage({ organizing, onSearch }: { organizing: boolean; onSearch: () => void }) {
  const { jarvis } = useConfig();
  const now = useNow();
  const today = forcedDate ?? toIsoDate(now);
  const time = now.toTimeString().slice(0, 5);
  const date = parseDate(today);
  const data = useApi<TodayData>("/api/today");
  const { layout, screen, customized, error, save } = useLayout();
  const [dragged, setDragged] = useState<string | null>(null);

  const visible = (layout ?? []).filter((t) => !t.hidden);
  const hidden = (layout ?? []).filter((t) => t.hidden);
  const drop = (e: DragEvent, target: string) => {
    e.preventDefault();
    if (!layout || !dragged) return;
    const after = visible.findIndex((t) => t.id === dragged) < visible.findIndex((t) => t.id === target);
    save(placeTile(layout, dragged, target, after));
    setDragged(null);
  };

  return (
    <main className="home">
      <header className="home-head">
        <h1>
          {capital(weekdayName(date))} {date.getDate()}
        </h1>
        <button className="search-bar" onClick={onSearch}>
          <Icon name="search" size={19} />
          <span>{jarvis ? "Chercher ou demander à Jarvis" : "Chercher dans mes notes"}</span>
          <kbd>Ctrl K</kbd>
        </button>
        <time>{time}</time>
      </header>

      {!organizing && <AlertBanner />}

      {organizing && (
        <section className="organize-bar" aria-label="Organiser">
          <p>
            <strong>Organiser l'accueil {screen === "phone" ? "du téléphone" : "du PC"}</strong>
            <span>
              {screen === "phone" ? "Déplace les tuiles avec les flèches." : "Glisse les tuiles, ou utilise les flèches."} Tout est
              enregistré au fur et à mesure.
            </span>
            {error && <span className="problem">Pas enregistré : le Cockpit ne répond pas.</span>}
          </p>
          {customized && (
            <button className="button" onClick={() => save(null)}>
              Disposition d'origine
            </button>
          )}
          <a className="button action" href="#">
            Terminé
          </a>
        </section>
      )}

      {data.error && !data.data && <p className="problem">Le Cockpit n'arrive pas à lire tes données : {data.error}</p>}

      <div className={`tiles${organizing ? " organizing" : ""}`}>
        <AgendaTile today={today} time={time} />
        {visible.map((placement, index) => {
          const tile = TILES.find((t) => t.id === placement.id)!;
          const Content = tile.content;
          return (
            <section
              key={tile.id}
              className={`tile size-${placement.size} color-${tile.color}${isPlaceholder(tile) ? " quiet" : ""}${dragged === tile.id ? " dragged" : ""}`}
              draggable={organizing}
              onDragStart={(e) => {
                e.dataTransfer.effectAllowed = "move";
                e.dataTransfer.setData("text/plain", tile.id);
                setDragged(tile.id);
              }}
              onDragEnd={() => setDragged(null)}
              onDragOver={(e) => organizing && dragged && e.preventDefault()}
              onDrop={(e) => drop(e, tile.id)}
            >
              <h2>{tile.href && !organizing ? <a href={tile.href}>{tile.name}</a> : tile.name}</h2>
              {organizing && layout ? (
                <TileControls
                  name={tile.name}
                  placement={placement}
                  first={index === 0}
                  last={index === visible.length - 1}
                  onMove={(step) => save(moveTile(layout, tile.id, step))}
                  onChange={(change) => save(changeTile(layout, tile.id, change))}
                />
              ) : (
                <Content today={data.data} reload={data.reload} />
              )}
            </section>
          );
        })}
      </div>

      {organizing && layout && hidden.length > 0 && (
        <section className="hidden-tiles">
          <h2>Tuiles cachées</h2>
          <div>
            {hidden.map((t) => (
              <button key={t.id} className="button" onClick={() => save(changeTile(layout, t.id, { hidden: false }))}>
                Afficher {TILES.find((x) => x.id === t.id)!.name}
              </button>
            ))}
          </div>
        </section>
      )}
    </main>
  );
}

function TileControls({
  name,
  placement,
  first,
  last,
  onMove,
  onChange,
}: {
  name: string;
  placement: TilePlacement;
  first: boolean;
  last: boolean;
  onMove: (step: -1 | 1) => void;
  onChange: (change: Partial<Omit<TilePlacement, "id">>) => void;
}) {
  const wide = placement.size === "wide";
  return (
    <div className="tile-controls">
      <button className="button" onClick={() => onMove(-1)} disabled={first} aria-label={`Avancer ${name}`}>
        <Icon name="left" size={18} />
      </button>
      <button className="button" onClick={() => onMove(1)} disabled={last} aria-label={`Reculer ${name}`}>
        <Icon name="right" size={18} />
      </button>
      <button
        className="button"
        onClick={() => onChange({ size: wide ? "small" : "wide" })}
        aria-label={`${wide ? "Réduire" : "Élargir"} ${name}`}
      >
        {wide ? "Réduire" : "Élargir"}
      </button>
      <button className="button" onClick={() => onChange({ hidden: true })} aria-label={`Cacher ${name}`}>
        Cacher
      </button>
    </div>
  );
}

/** Main tile: the next appointment or exam. */
function AgendaTile({ today, time }: { today: string; time: string }) {
  const { data, error } = useApi<CalendarData>(`/api/agenda/calendar?from=${today}&to=${addDaysIso(today, DAYS_AHEAD)}`);
  const next = useMemo(() => (data ? upcomingEvents(data.days, today, time)[0] : undefined), [data, today, time]);
  return (
    <section className="tile hero">
      <Shadow />
      <h2>
        <a href={agendaLink(next?.date)}>Agenda</a>
        {next && (
          <span>
            {dayName(today, next.date)}
            {next.start && `, ${hour(next.start)}`}
          </span>
        )}
      </h2>
      {next ? (
        <p className="next-event">
          <span className="day-number">{dayOfMonth(next.date)}</span>
          <strong>{next.title}</strong>
        </p>
      ) : (
        <p className="next-event">
          <strong>{data ? "Rien de prévu" : error ? "Agenda illisible" : "Lecture de l'agenda…"}</strong>
        </p>
      )}
      <div className="buttons">
        <a className="button action" href={agendaLink(today, true)}>
          Ajouter
        </a>
        <a className="button dark" href="#agenda">
          Voir le mois
        </a>
      </div>
    </section>
  );
}
