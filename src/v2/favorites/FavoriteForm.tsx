// Form of a favorite, in a dialog.
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { MAX_GROUP, MAX_NAME, nameFromUrl, normalizeUrl, type Favorite } from "../../../shared/favorites.ts";
import { useUndo } from "../undo.tsx";
import { undoKey, useFavorites } from "./useFavorites.tsx";

export type FavoriteDraft = Omit<Favorite, "id"> & { id: string | null };

export function FavoriteForm({ initial, groups, onClose }: { initial: FavoriteDraft; groups: string[]; onClose: () => void }) {
  const { change } = useFavorites();
  const { defer } = useUndo();
  const [form, setForm] = useState(initial);
  /** The name follows the address until the user writes one. */
  const [named, setNamed] = useState(initial.name !== "");
  const [problem, setProblem] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const listId = useId();
  const { id } = initial;
  const set = (values: Partial<FavoriteDraft>) => setForm((f) => ({ ...f, ...values }));

  useEffect(() => {
    const element = dialog.current;
    if (element && !element.open) element.showModal();
  }, []);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const failed = await change(id ? "/update" : "", form);
    setSaving(false);
    if (failed) setProblem(failed);
    else dialog.current?.close();
  };
  const remove = () => {
    defer({ id: undoKey(id!), label: `« ${initial.name} » supprimé`, commit: () => change("/remove", { id }) });
    dialog.current?.close();
  };

  return (
    <dialog
      ref={dialog}
      className="dialog"
      aria-label={id ? "Modifier le favori" : "Ajouter un favori"}
      onClose={onClose}
      onClick={(e) => e.target === dialog.current && dialog.current.close()}
    >
      <form onSubmit={submit}>
        <h2>{id ? "Modifier le favori" : "Ajouter un favori"}</h2>
        <label>
          Adresse
          <input
            required
            autoFocus={!initial.url}
            inputMode="url"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            placeholder="github.com"
            value={form.url}
            onChange={(e) => {
              const url = normalizeUrl(e.target.value);
              set({ url: e.target.value, ...(named ? {} : { name: url ? nameFromUrl(url) : "" }) });
              setProblem(null);
            }}
          />
        </label>
        <label>
          Nom
          <input
            required
            autoFocus={!!initial.url && !id}
            maxLength={MAX_NAME}
            value={form.name}
            onChange={(e) => {
              set({ name: e.target.value });
              setNamed(true);
            }}
          />
        </label>
        <label>
          Groupe
          <input
            maxLength={MAX_GROUP}
            list={listId}
            placeholder="Divers"
            value={form.group}
            onChange={(e) => set({ group: e.target.value })}
          />
          <datalist id={listId}>
            {groups.map((g) => (
              <option key={g} value={g} />
            ))}
          </datalist>
        </label>
        <label className="check">
          <input type="checkbox" checked={form.pinned} onChange={(e) => set({ pinned: e.target.checked })} />
          Montrer sur l'accueil
        </label>
        {problem && (
          <p className="problem" role="alert">
            {problem}
          </p>
        )}
        <div className="buttons end">
          {id && (
            <button type="button" className="button to-left" onClick={remove}>
              Supprimer
            </button>
          )}
          <button type="button" className="button" onClick={() => dialog.current?.close()}>
            Fermer
          </button>
          <button className="button action" disabled={saving}>
            {id ? "Enregistrer" : "Ajouter"}
          </button>
        </div>
      </form>
    </dialog>
  );
}
