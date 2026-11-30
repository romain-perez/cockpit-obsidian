// Cockpit plugin for Obsidian: opens the Cockpit dashboard in an Obsidian tab ("Hologramme" style).
// Data comes from the Cockpit server (Google sync, git, Drive stay there); this plugin only shows it.
import { App, Plugin, PluginSettingTab, Setting, type WorkspaceLeaf } from "obsidian";
import "../../../src/styles.css"; // the web interface, scoped to the tab when building (scope-css.ts)
import "./hologram.css";
import "./styles.css";
import { CockpitView, VIEW_TYPE } from "./view.tsx";

interface CockpitSettings {
  serverUrl: string;
  openOnStartup: boolean;
}

const DEFAULT_SETTINGS: CockpitSettings = {
  serverUrl: "http://127.0.0.1:4321",
  openOnStartup: false,
};

export default class CockpitPlugin extends Plugin {
  settings: CockpitSettings = { ...DEFAULT_SETTINGS };

  async onload(): Promise<void> {
    this.settings = { ...DEFAULT_SETTINGS, ...((await this.loadData()) as Partial<CockpitSettings> | null) };

    this.registerView(VIEW_TYPE, (leaf: WorkspaceLeaf) => new CockpitView(leaf, { serverUrl: () => this.settings.serverUrl }));
    this.registerHoverLinkSource(VIEW_TYPE, { display: "Cockpit", defaultMod: true });
    this.addRibbonIcon("gauge", "Ouvrir le Cockpit", () => void this.openCockpit());
    this.addCommand({ id: "open", name: "Ouvrir le Cockpit", callback: () => void this.openCockpit() });
    this.addSettingTab(new CockpitSettingTab(this.app, this));

    if (this.settings.openOnStartup) this.app.workspace.onLayoutReady(() => void this.openCockpit());
  }

  /** Focuses the Cockpit tab, or opens one. */
  async openCockpit(): Promise<void> {
    const { workspace } = this.app;
    const existing = workspace.getLeavesOfType(VIEW_TYPE)[0];
    const leaf = existing ?? workspace.getLeaf("tab");
    if (!existing) await leaf.setViewState({ type: VIEW_TYPE, active: true });
    await workspace.revealLeaf(leaf);
  }

  async saveSettings(): Promise<void> {
    await this.saveData(this.settings);
    for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE)) if (leaf.view instanceof CockpitView) leaf.view.renderHud();
  }
}

class CockpitSettingTab extends PluginSettingTab {
  private readonly plugin: CockpitPlugin;

  constructor(app: App, plugin: CockpitPlugin) {
    super(app, plugin);
    this.plugin = plugin;
  }

  display(): void {
    const { containerEl } = this;
    containerEl.empty();
    new Setting(containerEl)
      .setName("Adresse du serveur")
      .setDesc("Où tourne le Cockpit (le service qui lit le vault et synchronise Google).")
      .addText((text) =>
        text
          .setPlaceholder(DEFAULT_SETTINGS.serverUrl)
          .setValue(this.plugin.settings.serverUrl)
          .onChange(async (value) => {
            this.plugin.settings.serverUrl = value.trim().replace(/\/+$/, "") || DEFAULT_SETTINGS.serverUrl;
            await this.plugin.saveSettings();
          }),
      );
    new Setting(containerEl)
      .setName("Ouvrir au démarrage")
      .setDesc("Ouvre l'onglet du Cockpit quand Obsidian démarre.")
      .addToggle((toggle) =>
        toggle.setValue(this.plugin.settings.openOnStartup).onChange(async (value) => {
          this.plugin.settings.openOnStartup = value;
          await this.plugin.saveSettings();
        }),
      );
  }
}
