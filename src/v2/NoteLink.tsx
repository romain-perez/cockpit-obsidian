// Link to a note of the vault known by its path (from the configuration). Opened in Obsidian like the others.
import type { ReactNode } from "react";
import { useConfig } from "../config.tsx";

export function NoteLink({ path, children }: { path: string; children: ReactNode }) {
  const { vaultName } = useConfig();
  const file = encodeURIComponent(path.replace(/\.md$/, ""));
  return (
    <a className="more" href={`obsidian://open?vault=${encodeURIComponent(vaultName)}&file=${file}`} title={path}>
      {children}
    </a>
  );
}
