// Notes: journal of the assistant, notes changed recently, folders of the personal space.
import type { ActivityData, NoteSummary, PersonalData } from "../../../shared/types.ts";
import { useApi } from "../../api.ts";
import { capital, shortDate } from "../format.ts";
import { longDate, parseDate, plural } from "../../utils.ts";
import { AppPage, Loading } from "../AppPage.tsx";

const TABS = [
  { id: "journal", label: "Journal" },
  { id: "recent", label: "Récentes" },
  { id: "folders", label: "Dossiers" },
] as const;

export function NotesPage({ tab: asked }: { tab: string | null }) {
  const tab = TABS.find((t) => t.id === asked)?.id ?? "journal";
  const activity = useApi<ActivityData>("/api/activity", tab === "journal");
  const personal = useApi<PersonalData>("/api/personal", tab !== "journal");
  const { data, error } = tab === "journal" ? activity : personal;
  return (
    <AppPage page="notes" title="Notes" tabs={TABS} active={tab}>
      {!data ? (
        <Loading error={error} />
      ) : tab === "journal" ? (
        <JournalTab data={activity.data!} />
      ) : tab === "recent" ? (
        <section className="tile reading">
          <NoteList notes={personal.data!.recent} />
        </section>
      ) : (
        <div className="columns three">
          {personal.data!.folders.map((folder) => (
            <section key={folder.name} className="tile color-accent">
              <h2>
                {folder.name} <span>{plural(folder.noteCount, "note")}</span>
              </h2>
              <NoteList notes={folder.recent} />
              {folder.link && (
                <a className="more" href={folder.link}>
                  Note principale
                </a>
              )}
            </section>
          ))}
        </div>
      )}
    </AppPage>
  );
}

/** Entries of the journal, one tile per day. */
function JournalTab({ data }: { data: ActivityData }) {
  const days = [...new Set(data.journal.map((e) => e.date))];
  if (!days.length) return <p className="muted">Le journal est vide.</p>;
  return (
    <div className="reading">
      {days.map((date) => (
        <section key={date} className="tile color-accent">
          <h2>{capital(longDate(parseDate(date)))}</h2>
          <ul className="journal">
            {data.journal
              .filter((e) => e.date === date)
              .map((entry, i) => (
                <li key={entry.title + i}>
                  <a href={entry.link}>{entry.title}</a>
                  {entry.request && <p className="muted">{entry.request}</p>}
                  {entry.nextStep && (
                    <p>
                      <span className="muted">Ensuite : </span>
                      {entry.nextStep}
                    </p>
                  )}
                </li>
              ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

const NoteList = ({ notes }: { notes: NoteSummary[] }) => (
  <ul className="note-list">
    {notes.map((note) => (
      <li key={note.path}>
        <a href={note.link} title={note.path}>
          {note.title}
        </a>
        <small>{shortDate(note.modifiedAt)}</small>
      </li>
    ))}
  </ul>
);
