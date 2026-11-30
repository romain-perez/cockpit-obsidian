// Where the interface runs: the browser (web version) or an Obsidian tab (extras/obsidian-plugin).
// Everything that depends on it goes through the host: server calls, opening notes, navigation, keyboard.
export interface Host {
  kind: "web" | "obsidian";
  /** Calls the Cockpit server (path starting with /api). */
  fetch: (path: string, init?: { method?: string; headers?: Record<string, string>; body?: string }) => Promise<Response>;
  /** Opens a note link (obsidian://open?…). The click event is given when there is one (modifier keys). */
  openNote: (link: string, event?: MouseEvent) => void;
  /** Current view of the Cockpit, and how to follow its changes. */
  readRoute: () => string;
  writeRoute: (path: string) => void;
  onRouteChange: (listener: () => void) => () => void;
  /** Where keyboard shortcuts and link clicks are listened to (the window, or the Cockpit tab only). */
  events: () => EventTarget;
}

const webHost: Host = {
  kind: "web",
  fetch: (path, init) => fetch(path, init),
  openNote: (link) => {
    fetch("/api/open-note", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ link }) }).then(
      (r) => {
        if (!r.ok) location.href = link;
      },
      () => {
        location.href = link;
      },
    );
  },
  readRoute: () => location.hash.replace(/^#/, ""),
  writeRoute: (path) => history.replaceState(null, "", location.pathname + location.search + (path ? `#${path}` : "")),
  onRouteChange: (listener) => {
    addEventListener("hashchange", listener);
    return () => removeEventListener("hashchange", listener);
  },
  events: () => window,
};

let current: Host = webHost;

/** The plugin installs its host before rendering the interface. */
export const setHost = (host: Host): void => {
  current = host;
};
export const host = (): Host => current;
