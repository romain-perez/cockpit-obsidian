// The Cockpit tab: renders the whole Cockpit interface (src/App.tsx) inside Obsidian, through an Obsidian host:
// server calls with requestUrl, notes opened in Obsidian, navigation kept by the tab, shortcuts only inside the tab.
import { ItemView, Keymap, requestUrl, type ViewStateResult, type WorkspaceLeaf } from "obsidian";
import { StrictMode } from "react";
import { createRoot, type Root } from "react-dom/client";
import App from "../../../src/App.tsx";
import { setHost, type Host } from "../../../src/host.ts";
import { notePathFromLink, resolveExternalLink } from "./logic.ts";
import { TodayHud } from "./TodayHud.tsx";

export const VIEW_TYPE = "cockpit-hud";

export interface ViewSettings {
  serverUrl: () => string;
}

export class CockpitView extends ItemView {
  private root: Root | null = null;
  private appEl: HTMLDivElement | null = null;
  private route = "";
  private readonly routeListeners = new Set<() => void>();
  private readonly settings: ViewSettings;

  constructor(leaf: WorkspaceLeaf, settings: ViewSettings) {
    super(leaf);
    this.settings = settings;
  }

  getViewType(): string {
    return VIEW_TYPE;
  }

  getDisplayText(): string {
    return "Cockpit";
  }

  getIcon(): string {
    return "gauge";
  }

  // The current view of the Cockpit is saved with the workspace (same view after a restart)
  getState(): Record<string, unknown> {
    return { ...super.getState(), route: this.route };
  }

  async setState(state: unknown, result: ViewStateResult): Promise<void> {
    const route = (state as { route?: unknown } | null)?.route;
    if (typeof route === "string" && route !== this.route) {
      this.route = route;
      this.routeListeners.forEach((listener) => listener());
    }
    await super.setState(state, result);
  }

  async onOpen(): Promise<void> {
    this.contentEl.empty();
    this.contentEl.addClass("cockpit-view");
    this.appEl = this.contentEl.createDiv({ cls: "cockpit-app", attr: { tabindex: "-1" } });
    this.registerDomEvent(this.appEl, "click", this.onLinkClick);
    this.registerDomEvent(this.appEl, "mouseover", this.onLinkHover);
    setHost(this.host);
    this.root = createRoot(this.appEl);
    this.renderHud();
    this.appEl.focus({ preventScroll: true });
  }

  async onClose(): Promise<void> {
    this.root?.unmount();
    this.root = null;
  }

  /** Renders again (after a change of settings). */
  renderHud(): void {
    this.root?.render(
      <StrictMode>
        <App key={this.settings.serverUrl()} todayHome={(today) => <TodayHud today={today} />} />
      </StrictMode>,
    );
  }

  private readonly host: Host = {
    kind: "obsidian",
    // Obsidian's requestUrl: no CORS, the data server stays on its own address
    fetch: async (path, init) => {
      const response = await requestUrl({
        url: `${this.settings.serverUrl()}${path}`,
        method: init?.method ?? "GET",
        headers: init?.headers,
        body: init?.body,
        throw: false,
      });
      const empty = response.status === 204 || response.status === 304;
      return new Response(empty ? null : response.arrayBuffer, { status: response.status, headers: response.headers });
    },
    openNote: (link, event) => {
      const path = notePathFromLink(link, this.app.vault.getName());
      if (path === null) window.open(link);
      else void this.app.workspace.openLinkText(path, "", (event && Keymap.isModEvent(event)) || "tab");
    },
    readRoute: () => this.route,
    writeRoute: (path) => {
      this.route = path;
      this.app.workspace.requestSaveLayout();
    },
    onRouteChange: (listener) => {
      this.routeListeners.add(listener);
      return () => this.routeListeners.delete(listener);
    },
    events: () => this.appEl ?? window,
  };

  /** Links other than notes (handled by the Cockpit) open outside Obsidian: web pages, server pages (Google connection). */
  private readonly onLinkClick = (event: MouseEvent): void => {
    const anchor = (event.target as HTMLElement | null)?.closest("a[href]");
    const href = anchor?.getAttribute("href");
    if (!href || href.startsWith("obsidian://")) return;
    event.preventDefault();
    const external = resolveExternalLink(href, this.settings.serverUrl());
    if (external) window.open(external);
  };

  /** Page preview of a note link (Ctrl + hover by default, like elsewhere in Obsidian). */
  private readonly onLinkHover = (event: MouseEvent): void => {
    const anchor = (event.target as HTMLElement | null)?.closest("a[href^='obsidian://']");
    const path = anchor ? notePathFromLink(anchor.getAttribute("href")!, this.app.vault.getName()) : null;
    if (!anchor || path === null) return;
    this.app.workspace.trigger("hover-link", { event, source: VIEW_TYPE, hoverParent: this, targetEl: anchor, linktext: path });
  };
}
