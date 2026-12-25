// Arrangement of the home tiles, one per kind of screen.
// State file: <server.stateFolder>/home-layout.json, written with safe-write (outside the vault).
import { join } from "node:path";
import { config } from "../../config.ts";
import { readJson, updateJson } from "../../core/safe-write.ts";
import { isScreen, parseLayout, type HomeLayout, type Screen } from "../../../shared/home-layout.ts";

type Stored = Partial<Record<Screen, HomeLayout>>;

const layoutFile = () => join(config().server.stateFolder, "home-layout.json");

/** Saved arrangement, or null (default one). A file edited by hand and broken counts as "nothing saved". */
export function readLayout(screen: Screen): HomeLayout | null {
  try {
    return parseLayout(readJson<Stored>(layoutFile())?.[screen]);
  } catch {
    return null;
  }
}

/** Saves an arrangement; null goes back to the default one. Returns false when the values are invalid. */
export async function saveLayout(screen: unknown, tiles: unknown): Promise<boolean> {
  if (!isScreen(screen)) return false;
  const layout = tiles === null ? null : parseLayout(tiles);
  if (tiles !== null && !layout) return false;
  await updateJson<Stored>(
    layoutFile(),
    (current) => {
      const { [screen]: _previous, ...others } = current ?? {};
      return layout ? { ...others, [screen]: layout } : others;
    },
    0o644,
  );
  return true;
}
