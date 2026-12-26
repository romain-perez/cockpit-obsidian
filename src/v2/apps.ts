// Every app of the Cockpit, and those to come.
import type { IconName } from "../components/Icon.tsx";

export interface AppEntry {
  id: string;
  name: string;
  icon: IconName;
  description: string;
  /** Address, or null when the app does not exist yet. */
  href: string | null;
  /** Only when this part of the configuration is on. */
  needs?: "devices";
}

export const APPS: readonly AppEntry[] = [
  { id: "agenda", name: "Agenda", icon: "week", description: "Rendez-vous, examens, cours", href: "#agenda" },
  { id: "tasks", name: "À faire", icon: "tasks", description: "Tout ce qui attend, école et projets", href: "#tasks" },
  { id: "school", name: "École", icon: "school", description: "Semaine, modules, notes, Drive", href: "#school" },
  { id: "projects", name: "Projets", icon: "projects", description: "Projets, dossiers de code, activité", href: "#projects" },
  { id: "notes", name: "Notes", icon: "journal", description: "Journal, notes récentes, dossiers perso", href: "#notes" },
  { id: "servers", name: "Serveurs", icon: "activity", description: "État, sauvegardes, alertes, redémarrages", href: "#servers" },
  { id: "jarvis", name: "Jarvis", icon: "personal", description: "Conversation et voix", href: "#jarvis" },
  { id: "favorites", name: "Favoris", icon: "star", description: "Tes sites, par groupe", href: "#favorites" },
  { id: "finances", name: "Finances", icon: "stats", description: "Budget du mois et remboursements", href: "#finances" },
  { id: "devices", name: "Appareils", icon: "phone", description: "Qui peut ouvrir le Cockpit", href: "#devices", needs: "devices" },
];
