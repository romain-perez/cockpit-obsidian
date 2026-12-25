// v2 interface: a home page made of tiles, and one page per app.
import { useEffect, useState } from "react";
import type { PublicConfig } from "../../shared/types.ts";
import { openNote, useApi } from "../api.ts";
import { Icon } from "../components/Icon.tsx";
import { Search } from "../components/Search.tsx";
import { ConfigContext } from "../config.tsx";
import { AgendaPage } from "./agenda/AgendaPage.tsx";
import { AppsPage } from "./AppsPage.tsx";
import { HomePage } from "./home/HomePage.tsx";
import { NotesPage } from "./notes/NotesPage.tsx";
import { ProjectsPage } from "./projects/ProjectsPage.tsx";
import { SchoolPage } from "./school/SchoolPage.tsx";
import { ServersPage } from "./servers/ServersPage.tsx";
import { ServersProvider } from "./servers/useServers.tsx";
import { TasksPage } from "./tasks/TasksPage.tsx";
import { useRoute, type Page } from "./routes.ts";
import { UndoProvider } from "./undo.tsx";

const NAVIGATION: { page: Page; label: string; href: string }[] = [
  { page: "home", label: "Accueil", href: "#" },
  { page: "apps", label: "Applis", href: "#apps" },
  { page: "jarvis", label: "Jarvis", href: "#jarvis" },
  { page: "organize", label: "Organiser", href: "#organize" },
];

/** Pages with a header of their own: on a wide screen it replaces the navigation. */
const OWN_HEADER: ReadonlySet<Page> = new Set(["agenda", "tasks", "school", "projects", "notes", "servers"]);

export default function App() {
  const { data: config, error } = useApi<PublicConfig>("/api/config");
  if (!config) return <p className="loading">{error ? `Le Cockpit ne répond pas : ${error}` : "Ouverture du Cockpit…"}</p>;
  return (
    <ConfigContext.Provider value={config}>
      <ServersProvider enabled={config.servers}>
        <UndoProvider>
          <Shell />
        </UndoProvider>
      </ServersProvider>
    </ConfigContext.Provider>
  );
}

function Shell() {
  const { page, tab, date, add } = useRoute();
  const [searching, setSearching] = useState(false);

  useEffect(() => {
    scrollTo(0, 0); // in braces: recent browsers return a promise, which React would take for a cleanup function
  }, [page]);

  // "/" or Ctrl+K: search
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = (e.target as HTMLElement).closest("input, textarea, select, dialog");
      if (e.key.toLowerCase() === "k" && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        setSearching(true);
      } else if (e.key === "/" && !typing) {
        e.preventDefault();
        setSearching(true);
      }
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, []);

  // Notes open in Obsidian through the server (browsers often block these links)
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const anchor = (e.target as HTMLElement).closest?.("a[href^='obsidian://']");
      if (!anchor || e.button !== 0 || e.ctrlKey || e.metaKey) return;
      e.preventDefault();
      openNote(anchor.getAttribute("href")!, e);
    };
    addEventListener("click", onClick);
    return () => removeEventListener("click", onClick);
  }, []);

  return (
    <>
      <a className="skip" href="#content" onClick={(e) => (e.preventDefault(), document.getElementById("content")?.focus())}>
        Aller au contenu
      </a>
      <div className={`shell page-${page}${OWN_HEADER.has(page) ? " own-header" : ""}`} id="content" tabIndex={-1}>
        {page === "agenda" ? (
          <AgendaPage date={date} add={add} />
        ) : page === "tasks" ? (
          <TasksPage />
        ) : page === "school" ? (
          <SchoolPage tab={tab} />
        ) : page === "projects" ? (
          <ProjectsPage tab={tab} />
        ) : page === "notes" ? (
          <NotesPage tab={tab} />
        ) : page === "servers" ? (
          <ServersPage />
        ) : page === "apps" ? (
          <AppsPage />
        ) : page === "jarvis" ? (
          <main className="simple-page">
            <h1>Jarvis</h1>
            <section className="tile">
              <p>
                Sa conversation et sa voix arrivent ici à une prochaine étape. En attendant, il répond sur Telegram et dans son application.
              </p>
            </section>
          </main>
        ) : (
          <HomePage organizing={page === "organize"} onSearch={() => setSearching(true)} />
        )}
      </div>
      <nav className="navigation" aria-label="Navigation">
        {NAVIGATION.map((item) => (
          <a key={item.page} href={item.href} aria-current={item.page === page ? "page" : undefined}>
            {item.label}
          </a>
        ))}
        {page !== "home" && page !== "organize" && (
          <button className="nav-search" onClick={() => setSearching(true)}>
            <Icon name="search" size={18} /> Chercher
          </button>
        )}
      </nav>
      {searching && <Search onClose={() => setSearching(false)} />}
    </>
  );
}
