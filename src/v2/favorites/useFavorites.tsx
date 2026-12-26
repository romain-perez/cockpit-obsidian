// Favorites, read once for the page, the home tile and the search.
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import type { Favorite } from "../../../shared/favorites.ts";
import type { FavoritesData } from "../../../shared/types.ts";
import { post, useApi } from "../../api.ts";
import { useUndo } from "../undo.tsx";

interface Favorites {
  /** Without those being removed ("Annuler" still possible). Null: not read yet. */
  favorites: Favorite[] | null;
  link: string | null;
  error: string | null;
  /** Sends a change; resolves to what went wrong, or null. */
  change: (route: "" | "/update" | "/place" | "/remove", body: unknown) => Promise<string | null>;
}

const FavoritesContext = createContext<Favorites | null>(null);

export function useFavorites(): Favorites {
  const favorites = useContext(FavoritesContext);
  if (!favorites) throw new Error("useFavorites() outside of <FavoritesProvider>");
  return favorites;
}

export const undoKey = (id: string) => `favorite-${id}`;

export function FavoritesProvider({ children }: { children: ReactNode }) {
  const { data: read, error } = useApi<FavoritesData>("/api/favorites");
  const [data, setData] = useState<FavoritesData | null>(null);
  const { isPending } = useUndo();
  useEffect(() => {
    if (read) setData(read);
  }, [read]);

  const change = useCallback(async (route: string, body: unknown): Promise<string | null> => {
    try {
      const response = await post(`/api/favorites${route}`, body);
      if (!response.ok) return (await response.text()) || "Action impossible.";
      setData((await response.json()) as FavoritesData);
      return null;
    } catch {
      return "Le Cockpit ne répond pas : rien n'est enregistré.";
    }
  }, []);

  const favorites = data && data.favorites.filter((f) => !isPending(undoKey(f.id)));
  return <FavoritesContext.Provider value={{ favorites, link: data?.link ?? null, error, change }}>{children}</FavoritesContext.Provider>;
}
