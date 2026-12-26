// Home tile: the starred favorites, one click away.
import { homeFavorites } from "../../../shared/favorites.ts";
import { useFavorites } from "./useFavorites.tsx";

export function FavoritesTile() {
  const { favorites, error } = useFavorites();
  if (!favorites) return <p className="muted">{error ? "Favoris illisibles" : "Lecture des favoris…"}</p>;
  if (!favorites.length) return <p className="muted">Ajoute ici les sites que tu ouvres souvent.</p>;
  return (
    <div className="chips">
      {homeFavorites(favorites).map((f) => (
        <a key={f.id} className="button" href={f.url} target="_blank" rel="noreferrer">
          {f.name}
        </a>
      ))}
    </div>
  );
}
