// The Cockpit tab: renders the interface of the Cockpit (src/App.tsx) inside Obsidian, through an Obsidian host:
// server calls with requestUrl, notes opened in Obsidian, navigation kept by the tab, shortcuts only inside the tab.
// It lives in a shadow root: neither the styles of Obsidian nor those of its theme reach it.
import { ItemView, Keymap, requestUrl, Scope, TFolder, type ViewStateResult, type WorkspaceLeaf } from "obsidian";
import { StrictMode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { setHost, type Host } from "../../../src/host.ts";
import interfaceStyles from "../../../src/styles.css?inline"; // scoped to the tab when building (scope-css.ts)
import themeStyles from "../../../src/theme.css?inline";
import { Connection } from "./Connection.tsx";
import frameStyles from "./frame.css?inline";
import { notePathFromLink, resolveExternalLink } from "./logic.ts";
import type { ServerConnection } from "./server.ts";

const PHONE_WIDTH = 720; // same limit as in src/styles.css

export const VIEW_TYPE = "cockpit-hud";

export interface ViewSettings {
  serverUrl: () => string;
  server: ServerConnection;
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
    // Obsidian keeps Ctrl+K for itself: when this tab is active, it is the search of the Cockpit
    this.scope = new Scope(this.app.scope);
    this.scope.register(["Mod"], "k", () => {
      this.appEl?.dispatchEvent(new KeyboardEvent("keydown", { key: "k", ctrlKey: true }));
      return false;
    });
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
    const shadow = this.contentEl.createDiv().attachShadow({ mode: "open" });
    shadow.createEl("style", { text: [themeStyles, interfaceStyles, frameStyles].join("\n") });
    this.appEl = shadow.createDiv({ cls: "cockpit-frame" }).createDiv({ cls: "cockpit-app", attr: { tabindex: "-1" } });
    this.registerDomEvent(this.appEl, "click", this.onLinkClick);
    this.registerDomEvent(this.appEl, "mouseover", this.onLinkHover);
    setHost(this.host);
    this.root = createRoot(this.appEl);
    this.root.render(
      <StrictMode>
        <Connection server={this.settings.server} folders={this.rootFolders} />
      </StrictMode>,
    );
    if (this.settings.server.state.phase !== "online") void this.settings.server.connect();
    this.appEl.focus({ preventScroll: true });
  }

  async onClose(): Promise<void> {
    this.root?.unmount();
    this.root = null;
    this.appEl = null;
  }

  private readonly rootFolders = (): string[] =>
    this.app.vault
      .getRoot()
      .children.filter((child) => child instanceof TFolder)
      .map((folder) => folder.name)
      .sort((a, b) => a.localeCompare(b, "fr"));

  private changeRoute(route: string): void {
    if (route === this.route) return;
    this.route = route;
    this.app.workspace.requestSaveLayout();
    this.routeListeners.forEach((listener) => listener());
  }

  private readonly host: Host = {
    kind: "obsidian",
    // Obsidian's requestUrl: no CORS, the data server stays on its own address
    fetch: async (path, init) => {
      const response = await requestUrl({
        url: `${this.settings.serverUrl()}${path}`,
        method: init?.method ?? "GET",
        headers: init?.headers,
        // Obsidian only sends text or raw data
        body: init?.body instanceof Blob ? await init.body.arrayBuffer() : init?.body,
        throw: false,
      });
      const empty = response.status === 204 || response.status === 304;
      return new Response(empty ? null : response.arrayBuffer, { status: response.status, headers: response.headers });
    },
    address: () => this.settings.serverUrl(),
    openNote: (link, event) => {
      const path = notePathFromLink(link, this.app.vault.getName());
      if (path === null) window.open(link);
      else void this.app.workspace.openLinkText(path, "", (event && Keymap.isModEvent(event)) || "tab");
    },
    readRoute: () => this.route,
    writeRoute: (route) => this.changeRoute(route),
    onRouteChange: (listener) => {
      this.routeListeners.add(listener);
      return () => this.routeListeners.delete(listener);
    },
    events: () => this.appEl ?? window,
    root: () => this.appEl ?? document,
    scrollToTop: () => this.appEl?.scrollTo(0, 0),
    narrow: () => !!this.appEl && this.appEl.clientWidth < PHONE_WIDTH,
    onResize: (listener) => {
      if (!this.appEl) return () => undefined;
      const observer = new ResizeObserver(listener);
      observer.observe(this.appEl);
      return () => observer.disconnect();
    },
  };

  /** Pages of the Cockpit stay in the tab; links other than notes (handled by the Cockpit) open outside Obsidian: web pages, server pages (Google connection). */
  private readonly onLinkClick = (event: MouseEvent): void => {
    const anchor = (event.target as HTMLElement | null)?.closest("a[href]");
    const href = anchor?.getAttribute("href");
    if (!href || href.startsWith("obsidian://")) return;
    event.preventDefault();
    if (href.startsWith("#")) return this.changeRoute(href.slice(1));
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
