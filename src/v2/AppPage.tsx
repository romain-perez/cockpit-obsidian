// Frame of an app: back button, title, tabs. A tab is an address, so the browser's back button works.
import type { ReactNode } from "react";
import { Icon } from "../components/Icon.tsx";
import type { Page } from "./routes.ts";

export interface Tab<T extends string> {
  id: T;
  label: string;
}

interface Props<T extends string> {
  page: Page;
  title: string;
  tabs?: readonly Tab<T>[];
  active?: T;
  /** At the end of the header line. */
  actions?: ReactNode;
  children: ReactNode;
}

export const AppPage = <T extends string>({ page, title, tabs, active, actions, children }: Props<T>) => (
  <main className="app-page">
    <header className="page-head">
      <a className="button back" href="#apps" aria-label="Retour aux applis">
        <Icon name="left" size={20} />
        <span>Applis</span>
      </a>
      <h1>{title}</h1>
      {tabs && (
        <nav className="tabs" aria-label={title}>
          {tabs.map((tab) => (
            <a key={tab.id} href={`#${page}/${tab.id}`} aria-current={tab.id === active ? "page" : undefined}>
              {tab.label}
            </a>
          ))}
        </nav>
      )}
      {actions}
    </header>
    {children}
  </main>
);

/** What replaces the content while the data is being read, or when it can't be. */
export const Loading = ({ error }: { error: string | null }) => (
  <p className={error ? "problem" : "muted"}>{error ? `Données illisibles : ${error}` : "Lecture du vault…"}</p>
);
