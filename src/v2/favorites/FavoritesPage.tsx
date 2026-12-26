// Favorites by group. One field to look for one, or to paste the address of a new one.
import { useState, type DragEvent, type FormEvent } from "react";
import { hostOf, looksLikeUrl, nameFromUrl, normalizeUrl, type Favorite } from "../../../shared/favorites.ts";
import { Icon } from "../../components/Icon.tsx";
import { Loading } from "../AppPage.tsx";
import { byGroup, matchFavorites } from "./favorites.ts";
import { FavoriteForm, type FavoriteDraft } from "./FavoriteForm.tsx";
import { Monogram } from "./Monogram.tsx";
import { useFavorites } from "./useFavorites.tsx";

export function FavoritesPage() {
  const { favorites, link, error, change } = useFavorites();
  const [text, setText] = useState("");
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState<FavoriteDraft | null>(null);
  const [dragged, setDragged] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  const all = favorites ?? [];
  const groups = byGroup(all).map((g) => g.name);
  const shown = matchFavorites(all, text);
  const typedUrl = looksLikeUrl(text) ? normalizeUrl(text) : null;
  const newUrl = typedUrl && !all.some((f) => f.url === typedUrl) ? typedUrl : null;
  const add = (url = "") => setForm({ id: null, url, name: url && nameFromUrl(url), group: groups.at(-1) ?? "", pinned: false });

  /** Enter: adds the address, or opens the only thing it can mean. */
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (newUrl) add(newUrl);
    else if (text.trim() && shown.length) window.open(shown[0].url, "_blank", "noopener,noreferrer");
  };
  const place = async (id: string, target: string, after: boolean) => setProblem(await change("/place", { id, target, after }));
  const drop = (e: DragEvent, target: Favorite) => {
    e.preventDefault();
    if (!dragged || dragged === target.id) return;
    const from = all.findIndex((f) => f.id === dragged);
    // Within a group it takes the place of the target; elsewhere it goes right before it
    const after = all[from]?.group === target.group && from < all.indexOf(target);
    void place(dragged, target.id, after);
    setDragged(null);
  };

  return (
    <main className="favorites">
      <header className="agenda-head">
        <a className="button back" href="#apps" aria-label="Retour aux applis">
          <Icon name="left" size={20} />
          <span>Applis</span>
        </a>
        <h1>Favoris</h1>
        <button className="button edit" aria-pressed={editing} disabled={!all.length} onClick={() => setEditing(!editing)}>
          {editing ? "Terminé" : "Modifier"}
        </button>
        <button className="button action" onClick={() => add()}>
          Ajouter
        </button>
      </header>
      <form className="quick-add" onSubmit={submit}>
        <div>
          <input
            aria-label="Chercher un favori, ou coller une adresse à ajouter"
            placeholder="Chercher, ou coller une adresse"
            autoCapitalize="none"
            spellCheck={false}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => e.key === "Escape" && setText("")}
          />
          {newUrl && <button className="button action">Ajouter ce site</button>}
        </div>
      </form>

      {problem && (
        <p className="problem" role="alert">
          {problem}
        </p>
      )}
      {!favorites ? (
        <Loading error={error} />
      ) : !all.length ? (
        <section className="tile">
          <p>Aucun favori pour l'instant.</p>
          <p className="muted">Colle une adresse dans le champ ci-dessus, ou touche « Ajouter ».</p>
        </section>
      ) : !shown.length && !newUrl ? (
        <p className="muted">Aucun favori pour « {text.trim()} ».</p>
      ) : (
        <div className="favorite-groups">
          {byGroup(shown).map((group) => (
            <section key={group.name} className="tile color-blue">
              <h2>{group.name}</h2>
              <ul>
                {group.favorites.map((f, i) => (
                  <li
                    key={f.id}
                    className={dragged === f.id ? "dragged" : ""}
                    draggable={editing}
                    onDragStart={(e) => {
                      e.dataTransfer.effectAllowed = "move";
                      e.dataTransfer.setData("text/plain", f.name);
                      setDragged(f.id);
                    }}
                    onDragEnd={() => setDragged(null)}
                    onDragOver={(e) => editing && dragged && e.preventDefault()}
                    onDrop={(e) => drop(e, f)}
                  >
                    {editing ? (
                      <div className="favorite">
                        <Monogram favorite={f} />
                        <span className="name">{f.name}</span>
                        <button
                          className="button"
                          aria-label={`Monter ${f.name}`}
                          disabled={i === 0}
                          onClick={() => place(f.id, group.favorites[i - 1].id, false)}
                        >
                          <Icon name="chevronUp" size={17} />
                        </button>
                        <button
                          className="button"
                          aria-label={`Descendre ${f.name}`}
                          disabled={i === group.favorites.length - 1}
                          onClick={() => place(f.id, group.favorites[i + 1].id, true)}
                        >
                          <Icon name="chevronDown" size={17} />
                        </button>
                        <button className="button" aria-label={`Modifier ${f.name}`} onClick={() => setForm(f)}>
                          <Icon name="pencil" size={17} />
                        </button>
                      </div>
                    ) : (
                      <a className="favorite" href={f.url} target="_blank" rel="noreferrer" title={f.url}>
                        <Monogram favorite={f} />
                        <span className="name">
                          {f.name}
                          <small>{hostOf(f.url)}</small>
                        </span>
                        {f.pinned && (
                          <span className="star" title="Aussi sur l'accueil">
                            <Icon name="star" size={17} />
                          </span>
                        )}
                      </a>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
      {link && all.length > 0 && (
        <a className="more under-tile" href={link}>
          Ouvrir la note Favoris dans Obsidian
        </a>
      )}
      {form && (
        <FavoriteForm
          key={form.id ?? "new"}
          initial={form}
          groups={groups}
          onClose={() => {
            setForm(null);
            if (!form.id) setText("");
          }}
        />
      )}
    </main>
  );
}
