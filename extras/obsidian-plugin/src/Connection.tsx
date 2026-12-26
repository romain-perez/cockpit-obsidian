// What the tab shows until the server of the Cockpit answers: what was found on this computer, and what is missing.
import { useState, useSyncExternalStore, type FormEvent } from "react";
import App from "../../../src/App.tsx";
import type { Problem, ServerConnection, ServerState } from "./server.ts";
import { MIN_NODE } from "./project.ts";

const REPOSITORY = "https://github.com/romain-perez/cockpit-obsidian";

const TITLES: Record<Problem, string> = {
  remote: "Le Cockpit ne répond pas",
  "no-project": "Il manque le projet du Cockpit",
  "old-project": "Le projet est trop ancien",
  "old-server": "Le Cockpit en marche est trop ancien",
  "no-node": "Il manque Node.js",
  "old-node": "Node.js est trop ancien",
  failed: "Le Cockpit n'a pas démarré",
};

export function Connection({ server, folders }: { server: ServerConnection; folders: () => string[] }) {
  const state = useSyncExternalStore(server.follow, server.current);
  if (state.phase === "online") return <App />;
  if (state.phase === "checking") return <p className="loading">Ouverture du Cockpit…</p>;
  if (state.phase === "searching") return <p className="loading">Recherche du projet sur cet ordinateur…</p>;
  if (state.phase === "starting") return <p className="loading">Démarrage du Cockpit…</p>;
  return (
    <div className="gate">
      {state.phase === "ready" ? <Ready server={server} state={state} folders={folders()} /> : <Missing server={server} state={state} />}
    </div>
  );
}

/** Project found, never started here yet. */
function Ready({ server, state, folders }: { server: ServerConnection; state: ServerState; folders: string[] }) {
  const [excluded, setExcluded] = useState<string[]>([]);
  const toggle = (folder: string) => setExcluded((list) => (list.includes(folder) ? list.filter((f) => f !== folder) : [...list, folder]));
  return (
    <section className="tile">
      <h1>Projet trouvé</h1>
      <p className="path">{state.project!.folder}</p>
      <p>Le Cockpit démarrera avec Obsidian et s'arrêtera avec lui, sur cet ordinateur.</p>
      {!state.project!.configured && folders.length > 0 && (
        <fieldset className="folders">
          <legend>Dossiers à ne jamais lire</legend>
          {folders.map((folder) => (
            <label key={folder}>
              <input type="checkbox" checked={excluded.includes(folder)} onChange={() => toggle(folder)} />
              {folder}
            </label>
          ))}
        </fieldset>
      )}
      <div className="buttons">
        <button className="button action" onClick={() => void server.start(excluded)}>
          Démarrer le Cockpit
        </button>
      </div>
    </section>
  );
}

function Missing({ server, state }: { server: ServerConnection; state: ServerState }) {
  const problem = state.problem!;
  return (
    <section className="tile">
      <h1>{TITLES[problem]}</h1>
      <Explanation problem={problem} state={state} />
      {problem === "no-project" && <FolderForm server={server} />}
      <div className="buttons">
        <button className="button action" onClick={() => void server.connect()}>
          Réessayer
        </button>
      </div>
    </section>
  );
}

function Explanation({ problem, state: { detail, project } }: { problem: Problem; state: ServerState }) {
  switch (problem) {
    case "remote":
      return <p>{detail ?? "Vérifie l'adresse du serveur dans les réglages du plugin."}</p>;
    case "no-project":
      return (
        <>
          <p>
            Ce plugin affiche le Cockpit, mais c'est le projet qui lit tes notes. Il n'est pas sur cet ordinateur. Clone-le dans ton dossier
            personnel, puis réessaie :
          </p>
          <pre>git clone {REPOSITORY}.git</pre>
        </>
      );
    case "old-project":
      return (
        <>
          <p>Il est sur cet ordinateur, mais dans une version que ce plugin ne connaît pas. Mets-le à jour, puis réessaie :</p>
          <pre>git -C "{project!.folder}" pull</pre>
        </>
      );
    case "old-server":
      return <p>Mets le projet à jour, puis redémarre le Cockpit.</p>;
    case "no-node":
    case "old-node":
      return (
        <p>
          Le projet est là, mais le Cockpit a besoin de Node.js {MIN_NODE} ou plus récent
          {problem === "old-node" ? ` (version trouvée : ${detail})` : ""}. Installe-le depuis <a href="https://nodejs.org">nodejs.org</a>,
          puis réessaie.
        </p>
      );
    case "failed":
      return <pre>{detail}</pre>;
  }
}

/** The project is somewhere the search does not go. */
function FolderForm({ server }: { server: ServerConnection }) {
  const [folder, setFolder] = useState("");
  const [problem, setProblem] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setProblem(!(await server.useFolder(folder.trim())));
  };
  return (
    <form onSubmit={submit}>
      <label>
        Il est ailleurs ? Colle le chemin de son dossier
        <input value={folder} onChange={(e) => setFolder(e.target.value)} spellCheck={false} />
      </label>
      {problem && <p className="problem">Le projet n'est pas dans ce dossier.</p>}
      <div className="buttons">
        <button className="button" disabled={!folder.trim()}>
          Utiliser ce dossier
        </button>
      </div>
    </form>
  );
}
