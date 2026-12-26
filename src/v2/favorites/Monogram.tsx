import type { Favorite } from "../../../shared/favorites.ts";
import { initialOf, toneOf } from "./favorites.ts";

/** Initial of a favorite, in the color of its site. Drawn here: fetching the icon would tell each site about the visit. */
export const Monogram = ({ favorite: { name, url } }: { favorite: Favorite }) => (
  <span className={`monogram tone-${toneOf(url)}`} aria-hidden="true">
    {initialOf(name)}
  </span>
);
