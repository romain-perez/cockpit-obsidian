// Checking a task: hides it until it changes, or ticks a past exam in its module note. Undone with "Annuler".
import type { Task } from "../../../shared/types.ts";
import { postNow, useUndo } from "../undo.tsx";

export function useTaskCheck(reload: () => unknown) {
  const { defer, isPending } = useUndo();
  return {
    isChecked: (task: Task) => isPending(`task-${task.id}`),
    check: (task: Task) =>
      defer({
        id: `task-${task.id}`,
        label: task.tick ? "Test coché dans la note du module" : "Tâche faite",
        commit: async () => {
          await (task.tick
            ? postNow("/api/tasks/tick", task.tick)
            : postNow("/api/tasks/dismiss", { id: task.id, fingerprint: task.fingerprint }));
          await reload();
        },
      }),
  };
}
