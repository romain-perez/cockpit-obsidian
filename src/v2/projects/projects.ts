// Pure logic of the projects pages. Tested.
import type { CodeFolder, Project } from "../../../shared/types.ts";
import { shortDate } from "../format.ts";

export const commitsOf = (project: Project): number => project.folders.reduce((sum, f) => sum + (f.git?.commitsLast30Days ?? 0), 0);

/** Most active project of the last 30 days first; the others keep their order. */
export function withMostActiveFirst(projects: readonly Project[]): Project[] {
  const best = projects.reduce<Project | null>((a, b) => (commitsOf(b) > (a ? commitsOf(a) : 0) ? b : a), null);
  return best ? [best, ...projects.filter((p) => p !== best)] : [...projects];
}

/** "main, tout est poussé", "wip/v2, 3 fichiers pas commités, 2 commits à pousser" */
export function folderState(folder: CodeFolder): string {
  const { git } = folder;
  if (!git) return `Sans Git, modifié le ${shortDate(folder.modifiedAt)}`;
  const many = (n: number) => (n > 1 ? "s" : "");
  const changes = [
    git.uncommitted > 0 && `${git.uncommitted} fichier${many(git.uncommitted)} pas commité${many(git.uncommitted)}`,
    git.unpushed ? `${git.unpushed} commit${many(git.unpushed)} à pousser` : false,
  ].filter(Boolean);
  const calm = git.unpushed === null ? "rien à commiter" : "tout est poussé";
  return `${git.branch}, ${changes.length ? changes.join(", ") : calm}`;
}

/** True when something waits in the folder (shown in color). */
export const needsAttention = (folder: CodeFolder): boolean => !!folder.git && (folder.git.uncommitted > 0 || !!folder.git.unpushed);
