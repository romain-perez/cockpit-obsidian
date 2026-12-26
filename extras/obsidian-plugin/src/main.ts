// Cockpit plugin for Obsidian: opens the Cockpit in an Obsidian tab.
// Data comes from the server of the Cockpit (Google sync, git, Drive stay there); when it does not run, the plugin
// finds the project on this computer and starts it (server.ts).
import { App, FileSystemAdapter, Plugin, PluginSettingTab, requestUrl, Setting, type WorkspaceLeaf } from "obsidian";
import { readProject } from "./project.ts";
import { ServerConnection, type LocalChoices } from "./server.ts";
import "./styles.css";
import { CockpitView, VIEW_TYPE } from "./view.tsx";

const LOCAL_KEY = "cockpit"; // on this computer, for this vault: not in the settings, which Obsidian may synchronize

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
  server!: ServerConnection;

  async onload(): Promise<void> {
    this.settings = { ...DEFAULT_SETTINGS, ...((await this.loadData()) as Partial<CockpitSettings> | null) };

    const adapter = this.app.vault.adapter as FileSystemAdapter; // computers only (manifest.json)
    const serverUrl = () => this.settings.serverUrl;
    this.server = new ServerConnection({
      serverUrl,
      ping: async () => {
        const { status, text } = await requestUrl({ url: `${serverUrl()}/api/config`, throw: false });
        return { status, config: status === 200 ? JSON.parse(text) : null };
      },
      vaultFolder: adapter.getBasePath(),
      pluginFolder: adapter.getFullPath(this.manifest.dir ?? ""),
      load: () => this.localChoices(),
      save: (choices) => this.app.saveLocalStorage(LOCAL_KEY, choices),
    });
    this.register(() => this.server.stop());

    this.registerView(VIEW_TYPE, (leaf: WorkspaceLeaf) => new CockpitView(leaf, { serverUrl, server: this.server }));
    this.registerHoverLinkSource(VIEW_TYPE, { display: "Cockpit", defaultMod: true });
    this.addRibbonIcon("gauge", "Ouvrir le Cockpit", () => void this.openCockpit());
    this.addCommand({ id: "open", name: "Ouvrir le Cockpit", callback: () => void this.openCockpit() });
    this.addCommand({ id: "reconnect", name: "Se reconnecter au serveur", callback: () => void this.server.connect() });
    this.addSettingTab(new CockpitSettingTab(this.app, this));

    if (this.settings.openOnStartup) this.app.workspace.onLayoutReady(() => void this.openCockpit());
  }

  localChoices(): LocalChoices {
    return (this.app.loadLocalStorage(LOCAL_KEY) as LocalChoices | null) ?? {};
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
      .setDesc("Où tourne le Cockpit. S'il ne répond pas à une adresse de cet ordinateur, le plugin le démarre lui-même.")
      .addText((text) => {
        text.setPlaceholder(DEFAULT_SETTINGS.serverUrl).setValue(this.plugin.settings.serverUrl);
        // once the address is complete, not at each letter
        text.inputEl.addEventListener("change", () => {
          const value = text.getValue().trim().replace(/\/+$/, "") || DEFAULT_SETTINGS.serverUrl;
          this.plugin.settings.serverUrl = value;
          void this.plugin.saveSettings().then(() => this.plugin.server.connect());
        });
      });
    const local = this.plugin.localChoices();
    const folder = new Setting(containerEl)
      .setName("Dossier du projet")
      .setDesc("Trouvé tout seul la première fois. Propre à cet ordinateur.")
      .addText((text) => {
        text.setPlaceholder("Trouvé tout seul").setValue(local.folder ?? "");
        text.inputEl.addEventListener("change", async () => {
          const value = text.getValue().trim();
          const found = !value || !!(await readProject(value));
          folder.setDesc(found ? "Enregistré pour cet ordinateur." : "Le projet n'est pas dans ce dossier.");
          if (!found) return;
          const { folder: _former, ...choices } = this.plugin.localChoices();
          this.app.saveLocalStorage(LOCAL_KEY, value ? { ...choices, folder: value } : choices);
        });
      });
    new Setting(containerEl)
      .setName("Démarrer le serveur tout seul")
      .setDesc("Quand il ne tourne pas déjà. Il s'arrête avec Obsidian. Propre à cet ordinateur.")
      .addToggle((toggle) =>
        toggle
          .setValue(!!local.autoStart)
          .onChange((autoStart) => this.app.saveLocalStorage(LOCAL_KEY, { ...this.plugin.localChoices(), autoStart })),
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
