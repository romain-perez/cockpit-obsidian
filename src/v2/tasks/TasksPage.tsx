// "À faire": everything that waits, in the school and in the projects, the urgent first.
import { useState } from "react";
import type { Severity, Task, TodayData } from "../../../shared/types.ts";
import { useApi } from "../../api.ts";
import { plural } from "../../utils.ts";
import { AppPage, Loading } from "../AppPage.tsx";
import { postNow } from "../undo.tsx";
import { useTaskCheck } from "./useTaskCheck.ts";

const GROUPS: { severity: Severity; title: string }[] = [
  { severity: "urgent", title: "Urgent" },
  { severity: "warning", title: "À surveiller" },
  { severity: "info", title: "Quand tu peux" },
];

export function TasksPage() {
  const { data, error, reload } = useApi<TodayData>("/api/today");
  const { check, isChecked } = useTaskCheck(reload);
  const [problem, setProblem] = useState(false);
  const restore = async (task: Task) => {
    setProblem(!(await postNow("/api/tasks/restore", { id: task.id })));
    reload();
  };
  return (
    <AppPage page="tasks" title="À faire">
      {!data ? (
        <Loading error={error} />
      ) : (
        <div className="reading">
          {problem && <p className="problem">La tâche n'a pas pu être remise.</p>}
          {data.tasks.length === 0 && (
            <section className="tile">
              <p>Rien à faire : ni test proche, ni projet en retard.</p>
            </section>
          )}
          {GROUPS.map(({ severity, title }) => {
            const tasks = data.tasks.filter((t) => t.severity === severity);
            if (!tasks.length) return null;
            return (
              <section key={severity} className={`tile task-group ${severity}`}>
                <h2>{title}</h2>
                <ul className="tasks">
                  {tasks.map((task) => (
                    <li key={task.id} className={`${isChecked(task) ? "done" : ""} ${severity}`}>
                      <label>
                        <input type="checkbox" checked={isChecked(task)} disabled={isChecked(task)} onChange={() => check(task)} />
                        <span>
                          {task.title}
                          <small>{[task.when, task.detail].filter(Boolean).join(" · ")}</small>
                        </span>
                      </label>
                      {task.link && (
                        <a className="button" href={task.link} aria-label={`Ouvrir ${task.title}`}>
                          Ouvrir
                        </a>
                      )}
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
          {data.hiddenTasks.length > 0 && (
            <details className="tile quiet">
              <summary>{plural(data.hiddenTasks.length, "tâche faite", "tâches faites")}</summary>
              <p className="muted small">Elles reviennent toutes seules si quelque chose change.</p>
              <ul className="tasks">
                {data.hiddenTasks.map((task) => (
                  <li key={task.id}>
                    <span>
                      {task.title}
                      <small>{task.detail}</small>
                    </span>
                    <button className="button" onClick={() => restore(task)} aria-label={`Remettre ${task.title}`}>
                      Remettre
                    </button>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </div>
      )}
    </AppPage>
  );
}
