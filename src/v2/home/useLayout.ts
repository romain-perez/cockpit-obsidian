// Arrangement of the tiles: loaded from the server, saved at each change, one per kind of screen.
import { useEffect, useState } from "react";
import { completeLayout, parseLayout, type HomeLayout, type Screen } from "../../../shared/home-layout.ts";
import { post } from "../../api.ts";
import { DEFAULT_LAYOUT } from "./tiles.tsx";

const PHONE = "(max-width: 719px)";

export function useScreen(): Screen {
  const [phone, setPhone] = useState(() => matchMedia(PHONE).matches);
  useEffect(() => {
    const query = matchMedia(PHONE);
    const update = () => setPhone(query.matches);
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  return phone ? "phone" : "desktop";
}

export function useLayout() {
  const screen = useScreen();
  const [saved, setSaved] = useState<{ screen: Screen; tiles: HomeLayout | null } | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    let current = true;
    fetch(`/api/home/layout?screen=${screen}`)
      .then((r) => (r.ok ? r.json() : { tiles: null }))
      .catch(() => ({ tiles: null }))
      .then(({ tiles }) => current && setSaved({ screen, tiles: parseLayout(tiles) }));
    return () => {
      current = false;
    };
  }, [screen]);

  /** Saves a new arrangement; null: back to the default one. */
  const save = async (tiles: HomeLayout | null) => {
    setSaved({ screen, tiles });
    const ok = await post("/api/home/layout", { screen, tiles }).then(
      (r) => r.ok,
      () => false,
    );
    setError(!ok);
  };
  const ready = saved?.screen === screen;
  return { screen, layout: ready ? completeLayout(saved.tiles, DEFAULT_LAYOUT) : null, customized: ready && !!saved.tiles, error, save };
}
