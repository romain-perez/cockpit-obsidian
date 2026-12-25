// Every app of the Cockpit: those already in the v2, those still opened in the current interface, those to come.
import type { IconName } from "../components/Icon.tsx";

export interface AppEntry {
  id: string;
  name: string;
  icon: IconName;
  description: string;
  /** Address, or null when the app does not exist yet. */
  href: string | null;
  /** Still in the current interface ("/#…"). */
  previous?: boolean;
}

export const APPS: readonly AppEntry[] = [
  { id: "agenda", name: "Agenda", icon: "week", description: "Rendez-vous, examens, cours", href: "#agenda" },
  {
    id: "tasks",
    name: "À faire",
    icon: "tasks",
    description: "Tout ce qui attend, école et projets",
    href: "/#today/tasks",
    previous: true,
  },
  {
    id: "school",
    name: "École",
    icon: "school",
    description: "Semaine, modules, notes, refcards, Drive",
    href: "/#school",
    previous: true,
  },
  {
    id: "projects",
    name: "Projets",
    icon: "projects",
    description: "Fiches, dossiers de code, activité git",
    href: "/#projects/list",
    previous: true,
  },
  {
    id: "journal",
    name: "Journal",
    icon: "journal",
    description: "Journal et activité sur 90 jours",
    href: "/#today/journal",
    previous: true,
  },
  { id: "notes", name: "Notes perso", icon: "folder", description: "Dossiers et notes récentes", href: "/#personal", previous: true },
  { id: "servers", name: "Serveurs", icon: "activity", description: "État et redémarrage des services", href: null },
  { id: "jarvis", name: "Jarvis", icon: "personal", description: "Conversation et voix", href: null },
  { id: "favorites", name: "Favoris", icon: "external", description: "Liens internet", href: null },
  { id: "finances", name: "Finances", icon: "stats", description: "Budget et reste du mois", href: null },
];
