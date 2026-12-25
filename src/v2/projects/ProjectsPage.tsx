// Projects: current ones, archived ones, code folders without a sheet, activity.
import { useState } from "react";
import type { ActivityData, CodeFolder, Project, ProjectsData } from "../../../shared/types.ts";
import { openFolder, useApi } from "../../api.ts";
import { useConfig } from "../../config.tsx";
import { plural } from "../../utils.ts";
import { AppPage, Loading } from "../AppPage.tsx";
import { shortDate } from "../format.ts";
import { Shadow } from "../Shadow.tsx";
import { Sheet, Swatch } from "../Sheet.tsx";
import { ActivityTab, Heatmap } from "./ActivityTab.tsx";
import { commitsOf, folderState, needsAttention, withMostActiveFirst } from "./projects.ts";

const TABS = [
  { id: "active", label: "En cours" },
  { id: "archived", label: "Archivés" },
  { id: "folders", label: "Dossiers" },
  { id: "activity", label: "Activité" },
] as const;

export function ProjectsPage({ tab: asked }: { tab: string | null }) {
  const tab = TABS.find((t) => t.id === asked)?.id ?? "active";
  const projects = useApi<ProjectsData>("/api/projects", tab !== "activity");
  const activity = useApi<ActivityData>("/api/activity", tab === "activity" || tab === "active");
  const [open, setOpen] = useState<Project | null>(null);
  return (
    <AppPage page="projects" title="Projets" tabs={TABS} active={tab}>
      {tab === "activity" ? (
        activity.data ? (
          <ActivityTab data={activity.data} />
        ) : (
          <Loading error={activity.error} />
        )
      ) : !projects.data ? (
        <Loading error={projects.error} />
      ) : tab === "folders" ? (
        <FoldersTab data={projects.data} />
      ) : (
        <ProjectGrid
          projects={projects.data.projects.filter((p) => p.archived === (tab === "archived"))}
          main={tab === "active"}
          activity={activity.data}
          onOpen={setOpen}
        />
      )}
      {open && (
        <Sheet title={open.name} color={open.color} onClose={() => setOpen(null)}>
          <ProjectDetails project={open} />
        </Sheet>
      )}
    </AppPage>
  );
}

interface GridProps {
  projects: Project[];
  /** Shows the most active one as the main tile, with the activity beside. */
  main: boolean;
  activity: ActivityData | null;
  onOpen: (project: Project) => void;
}

function ProjectGrid({ projects, main, activity, onOpen }: GridProps) {
  const { projectsFolder } = useConfig();
  if (!projects.length)
    return (
      <section className="tile">
        <p>Aucun projet ici.</p>
        <p className="muted small">Un projet est une fiche de {projectsFolder} avec la propriété « espace: projets ».</p>
      </section>
    );
  const [first, ...rest] = main ? withMostActiveFirst(projects) : [null, ...projects];
  return (
    <div className="tiles projects">
      {first && (
        <section className="tile hero">
          <Shadow />
          <h2>
            <button onClick={() => onOpen(first)}>{first.name}</button>
            {commitsOf(first) > 0 && <span>le plus actif</span>}
          </h2>
          <p className="step">
            <small>{first.nextStep ? "Prochaine étape" : "État"}</small>
            {first.nextStep || first.status}
          </p>
          {first.folders[0] && (
            <p>
              {folderState(first.folders[0])}
              {commitsOf(first) > 0 && `, ${plural(commitsOf(first), "commit")} en 30 jours`}
            </p>
          )}
          <ProjectLinks project={first} hero />
        </section>
      )}
      {main && activity && (
        <section className="tile size-wide color-pink">
          <h2>
            <a href="#projects/activity">Activité sur 90 jours</a>
            <span>
              {plural(
                activity.days.reduce((sum, d) => sum + d.commits, 0),
                "commit",
              )}
            </span>
          </h2>
          {/* Above the title link that covers the tile, so that each day keeps its tooltip; same destination */}
          <a className="tile-part" href="#projects/activity" tabIndex={-1} aria-hidden="true">
            <Heatmap days={activity.days} field="commits" />
          </a>
          <ul className="feed">
            {activity.commits.slice(0, 2).map((c) => (
              <li key={c.at + c.message}>
                <span>
                  {c.project} : {c.message}
                </span>
                <small>{shortDate(c.at)}</small>
              </li>
            ))}
          </ul>
        </section>
      )}
      <div className="project-list">
        {rest.map((project) => (
          <button key={project!.name} className="tile project" onClick={() => onOpen(project!)}>
            <span className="name">
              <Swatch color={project!.color} />
              <strong>{project!.name}</strong>
            </span>
            <span className="next">{project!.nextStep || "Rien de prévu"}</span>
            <small className={project!.folders.some(needsAttention) ? "attention" : ""}>
              {project!.folders.some(needsAttention) ? folderState(project!.folders.find(needsAttention)!) : project!.status}
            </small>
          </button>
        ))}
      </div>
    </div>
  );
}

const EditorButton = ({ folder, action = false }: { folder: CodeFolder; action?: boolean }) => (
  <button
    className={`button pc-only${action ? " action" : ""}`}
    onClick={() => openFolder(folder.path)}
    aria-label={`Ouvrir ${folder.name} dans VS Code`}
  >
    {action ? "Ouvrir dans VS Code" : "VS Code"}
  </button>
);

function ProjectLinks({ project, hero = false }: { project: Project; hero?: boolean }) {
  const style = `button${hero ? " dark" : ""}`;
  return (
    <div className="buttons">
      {hero && project.folders[0] && <EditorButton folder={project.folders[0]} action />}
      <a className={style} href={project.sheet}>
        Fiche
      </a>
      {project.knowledgeBase && (
        <a className={style} href={project.knowledgeBase}>
          Documentation
        </a>
      )}
      {project.repository && (
        <a className={style} href={project.repository} target="_blank" rel="noreferrer">
          GitHub
        </a>
      )}
    </div>
  );
}

const ProjectDetails = ({ project }: { project: Project }) => (
  <>
    {project.status && <p className="muted">{project.status}</p>}
    {project.nextStep && (
      <p className="step">
        <small>Prochaine étape</small>
        {project.nextStep}
      </p>
    )}
    <FolderList folders={project.folders} />
    {!project.folders.length && <p className="muted">Pas de dossier de code</p>}
    <ProjectLinks project={project} />
  </>
);

const FolderList = ({ folders }: { folders: CodeFolder[] }) => (
  <ul className="folders">
    {folders.map((folder) => (
      <li key={folder.path}>
        <span>
          <strong title={folder.path}>{folder.name}</strong>
          <small className={needsAttention(folder) ? "attention" : ""}>
            {folderState(folder)}
            {folder.git?.lastCommit && `, dernier commit le ${shortDate(folder.git.lastCommit.date)}`}
          </small>
        </span>
        <EditorButton folder={folder} />
      </li>
    ))}
  </ul>
);

const FoldersTab = ({ data }: { data: ProjectsData }) => (
  <>
    <p className="muted">Dossiers de code sans fiche de projet</p>
    <div className="columns">
      {data.otherFolderGroups.map((group) => (
        <section key={group.name} className="tile color-pink">
          <h2>
            {group.name} <span>{group.folders.length}</span>
          </h2>
          <FolderList folders={group.folders} />
        </section>
      ))}
    </div>
  </>
);
