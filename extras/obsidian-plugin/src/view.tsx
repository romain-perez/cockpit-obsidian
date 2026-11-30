// The Cockpit tab: an Obsidian view that renders the HUD with React and links it to the vault.
import { ItemView, Keymap, requestUrl, type WorkspaceLeaf } from "obsidian";
import { StrictMode, type MouseEvent } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { TodayData, WidgetData } from "../../../shared/types.ts";
import { Hud, type HudData } from "./Hud.tsx";
import { notePathFromLink } from "./logic.ts";

export const VIEW_TYPE = "cockpit-hud";

export interface ViewSettings {
  serverUrl: () => string;
}

export class CockpitView extends ItemView {
  private root: Root | null = null;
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

  async onOpen(): Promise<void> {
    const container = this.contentEl;
    container.empty();
    container.addClass("cockpit-view");
    this.root = createRoot(container);
    this.renderHud();
  }

  async onClose(): Promise<void> {
    this.root?.unmount();
    this.root = null;
  }

  /** Renders again (after a change of settings). */
  renderHud(): void {
    this.root?.render(
      <StrictMode>
        <Hud
          key={this.settings.serverUrl()}
          load={this.fetchHud}
          onOpen={this.openLink}
          onHover={this.previewLink}
          webUrl={this.settings.serverUrl()}
        />
      </StrictMode>,
    );
  }

  // Obsidian's requestUrl: no CORS, the data server stays on its own address
  private fetchJson = async <T,>(path: string): Promise<T> => {
    const response = await requestUrl({ url: `${this.settings.serverUrl()}${path}`, throw: false });
    if (response.status !== 200) throw new Error(`${path} : réponse ${response.status}`);
    return response.json as T;
  };

  private fetchHud = async (): Promise<HudData> => {
    const [widget, today] = await Promise.all([this.fetchJson<WidgetData>("/api/widget"), this.fetchJson<TodayData>("/api/today")]);
    return { widget, today, loadedAt: new Date() };
  };

  /** A note of this vault opens in Obsidian (new tab, or split with the modifier key); anything else outside. */
  private openLink = (link: string, event: MouseEvent): void => {
    const path = notePathFromLink(link, this.app.vault.getName());
    if (path === null) {
      window.open(link);
      return;
    }
    void this.app.workspace.openLinkText(path, "", Keymap.isModEvent(event.nativeEvent) || "tab");
  };

  private previewLink = (link: string, event: MouseEvent): void => {
    const path = notePathFromLink(link, this.app.vault.getName());
    if (path === null) return;
    this.app.workspace.trigger("hover-link", {
      event: event.nativeEvent,
      source: VIEW_TYPE,
      hoverParent: this,
      targetEl: event.currentTarget as HTMLElement,
      linktext: path,
    });
  };
}
