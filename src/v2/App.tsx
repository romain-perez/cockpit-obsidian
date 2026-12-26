// v2 interface: a home page made of tiles, and one page per app.
import { useEffect, useState, type CSSProperties } from "react";
import { hostOf } from "../../shared/favorites.ts";
import type { PublicConfig } from "../../shared/types.ts";
import { openNote, useApi } from "../api.ts";
import { Search } from "../components/Search.tsx";
import { ConfigContext, useConfig } from "../config.tsx";
import { AgendaPage } from "./agenda/AgendaPage.tsx";
import { AppsPage } from "./AppsPage.tsx";
import { DevicesPage } from "./devices/DevicesPage.tsx";
import { FavoritesPage } from "./favorites/FavoritesPage.tsx";
import { matchFavorites } from "./favorites/favorites.ts";
import { FavoritesProvider, useFavorites } from "./favorites/useFavorites.tsx";
import { FinancesPage } from "./finances/FinancesPage.tsx";
import { HomePage } from "./home/HomePage.tsx";
import { JarvisPage } from "./jarvis/JarvisPage.tsx";
import { JarvisProvider, useJarvis } from "./jarvis/useJarvis.tsx";
import { NotesPage } from "./notes/NotesPage.tsx";
import { ProjectsPage } from "./projects/ProjectsPage.tsx";
import { SchoolPage } from "./school/SchoolPage.tsx";
import { ServersPage } from "./servers/ServersPage.tsx";
import { ServersProvider } from "./servers/useServers.tsx";
import { TasksPage } from "./tasks/TasksPage.tsx";
import type { Page, Route } from "./routes.ts";
import { isTab } from "./swipe.ts";
import { UndoProvider } from "./undo.tsx";
import { useRoute } from "./useRoute.ts";
import { useSwipe } from "./useSwipe.ts";

const NAVIGATION: { page: Page; label: string; href: string }[] = [
  { page: "home", label: "Accueil", href: "#" },
  { page: "apps", label: "Applis", href: "#apps" },
  { page: "jarvis", label: "Jarvis", href: "#jarvis" },
  { page: "organize", label: "Organiser", href: "#organize" },
];

/** Pages with a header of their own: on a wide screen it replaces the navigation. */
const OWN_HEADER: ReadonlySet<Page> = new Set([
  "agenda",
  "tasks",
  "school",
  "projects",
  "notes",
  "servers",
  "jarvis",
  "favorites",
  "finances",
  "devices",
]);

export default function App() {
  const { data: config, error } = useApi<PublicConfig>("/api/config");
  if (!config) return <p className="loading">{error ? `Le Cockpit ne répond pas : ${error}` : "Ouverture du Cockpit…"}</p>;
  return (
    <ConfigContext.Provider value={config}>
      <ServersProvider enabled={config.servers}>
        <UndoProvider>
          <FavoritesProvider>
            <Shell jarvisEnabled={config.jarvis} />
          </FavoritesProvider>
        </UndoProvider>
      </ServersProvider>
    </ConfigContext.Provider>
  );
}

function Shell({ jarvisEnabled }: { jarvisEnabled: boolean }) {
  const route = useRoute();
  return (
    <JarvisProvider enabled={jarvisEnabled} onPage={route.page === "jarvis"}>
      <Pages route={route} />
    </JarvisProvider>
  );
}

function Pages({ route: { page, tab, date, add } }: { route: Route }) {
  const { desktop } = useConfig();
  const jarvis = useJarvis();
  const { favorites } = useFavorites();
  /** Sites offered by the search, before the notes. */
  const findLinks = (query: string) =>
    matchFavorites(favorites ?? [], query)
      .slice(0, 3)
      .map((f) => ({ title: f.name, detail: hostOf(f.url), url: f.url }));
  const [searching, setSearching] = useState(false);
  const { neighbour, current, beside, bubble } = useSwipe(page);
  const tabIndex = NAVIGATION.findIndex((item) => item.page === page);

  useEffect(() => {
    // Opens on the last message (already drawn when the page came with a swipe)
    if (page === "jarvis") document.querySelector(".messages-end")?.scrollIntoView({ block: "end" });
    else scrollTo(0, 0);
    // no "return" above: recent browsers return a promise, which React would take for a cleanup function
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

  // Notes open in Obsidian through the server (browsers often block these links), when it is on this computer
  useEffect(() => {
    if (!desktop) return;
    const onClick = (e: MouseEvent) => {
      const anchor = (e.target as HTMLElement).closest?.("a[href^='obsidian://']");
      if (!anchor || e.button !== 0 || e.ctrlKey || e.metaKey) return;
      e.preventDefault();
      openNote(anchor.getAttribute("href")!, e);
    };
    addEventListener("click", onClick);
    return () => removeEventListener("click", onClick);
  }, [desktop]);

  /** From the search: the answer is read on the page of Jarvis. */
  const onAsk = (question: string) => {
    location.hash = "jarvis";
    void jarvis.ask(question);
  };

  const show = (page: Page) =>
    page === "agenda" ? (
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
    ) : page === "favorites" ? (
      <FavoritesPage />
    ) : page === "finances" ? (
      <FinancesPage tab={tab} />
    ) : page === "devices" ? (
      <DevicesPage />
    ) : page === "apps" ? (
      <AppsPage onSearch={() => setSearching(true)} />
    ) : page === "jarvis" ? (
      <JarvisPage />
    ) : (
      <HomePage organizing={page === "organize"} onSearch={() => setSearching(true)} />
    );

  return (
    <>
      <a className="skip" href="#content" onClick={(e) => (e.preventDefault(), document.getElementById("content")?.focus())}>
        Aller au contenu
      </a>
      {(neighbour ? [page, neighbour] : [page]).map((shown) => (
        // "home" for both: the same page, arranged or not. The neighbour keeps its element once it becomes the page.
        <div
          key={shown === "organize" ? "home" : shown}
          ref={shown === page ? current : beside}
          className={`shell page-${shown}${OWN_HEADER.has(shown) ? " own-header" : ""}${isTab(shown) ? " tab-page" : ""}${shown === page ? "" : " neighbour"}`}
          {...(shown === page ? { id: "content", tabIndex: -1 } : { inert: true })}
        >
          {show(shown)}
        </div>
      ))}
      <nav className="navigation" aria-label="Navigation">
        <span ref={bubble} className="bubble" hidden={tabIndex < 0} style={{ "--at": Math.max(0, tabIndex) } as CSSProperties} />
        {NAVIGATION.map((item) => (
          <a key={item.page} href={item.href} aria-current={item.page === page ? "page" : undefined}>
            {item.label}
          </a>
        ))}
      </nav>
      {searching && <Search onClose={() => setSearching(false)} findLinks={findLinks} {...(jarvis.enabled ? { onAsk } : {})} />}
    </>
  );
}
