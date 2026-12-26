// Where the interface runs: the browser, or a tab of Obsidian (extras/obsidian-plugin).
// Everything that depends on it goes through the host: server calls, opening notes, navigation, keyboard, size.
export interface HostRequest {
  method?: string;
  headers?: Record<string, string>;
  body?: string | Blob;
  keepalive?: boolean; // still leaves when the page is being closed
  cache?: "no-store";
}

export interface Host {
  kind: "web" | "obsidian";
  /** Calls the Cockpit server (path starting with "/"). */
  fetch: (path: string, init?: HostRequest) => Promise<Response>;
  /** Address of the server, for what is used outside the interface. */
  address: () => string;
  /** Opens a note link (obsidian://open?…). The click event is given when there is one (modifier keys). */
  openNote: (link: string, event?: MouseEvent) => void;
  /** Address of the current page (src/routes.ts), without "#". */
  readRoute: () => string;
  /** `quietly`: corrects the address of the page already shown. */
  writeRoute: (route: string, quietly?: boolean) => void;
  onRouteChange: (listener: () => void) => () => void;
  /** Where keys and clicks are listened to: the window, or the Cockpit tab only. */
  events: () => EventTarget;
  /** What contains the interface. */
  root: () => ParentNode;
  scrollToTop: () => void;
  /** Phone layout, below 720 px (the same limit as in styles.css). */
  narrow: () => boolean;
  onResize: (listener: () => void) => () => void;
}

const PHONE = "(max-width: 719px)";

const webHost: Host = {
  kind: "web",
  fetch: (path, init) => fetch(path, init),
  address: () => location.origin,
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
  writeRoute: (route, quietly) => {
    if (quietly) history.replaceState(null, "", `${location.pathname}${location.search}#${route}`);
    else location.hash = route;
  },
  onRouteChange: (listener) => {
    addEventListener("hashchange", listener);
    return () => removeEventListener("hashchange", listener);
  },
  events: () => window,
  root: () => document,
  scrollToTop: () => scrollTo(0, 0),
  narrow: () => matchMedia(PHONE).matches,
  onResize: (listener) => {
    const query = matchMedia(PHONE);
    query.addEventListener("change", listener);
    return () => query.removeEventListener("change", listener);
  },
};

let current: Host = webHost;

/** The plugin installs its host before rendering the interface. */
export const setHost = (host: Host): void => {
  current = host;
};
export const host = (): Host => current;

/** Listens to keys or clicks of the interface; gives back the function that stops. */
export function listen<K extends keyof WindowEventMap>(name: K, listener: (event: WindowEventMap[K]) => void): () => void {
  const target = host().events();
  target.addEventListener(name, listener as EventListener);
  return () => target.removeEventListener(name, listener as EventListener);
}
