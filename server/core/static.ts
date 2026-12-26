// Files of the compiled interface (dist/).
import { existsSync, statSync } from "node:fs";
import { join, normalize, sep } from "node:path";

const isFile = (path: string) => existsSync(path) && statSync(path).isFile();

/**
 * File answered for an address: the file itself, or the page of a folder ("/help" → help/index.html).
 * Unknown addresses, and anything outside the folder, get the main page.
 */
export function resolveStaticFile(folder: string, pathname: string): string {
  const root = folder.endsWith(sep) ? folder : folder + sep;
  let requested = "";
  try {
    requested = normalize(decodeURIComponent(pathname)).replace(/^(\.\.[/\\])+/, "");
  } catch {
    /* malformed % sequence: main page */
  }
  const path = join(root, requested);
  if (path.startsWith(root) && !path.includes("\0")) {
    if (isFile(path)) return path;
    const page = join(path, "index.html");
    if (isFile(page)) return page;
  }
  return join(root, "index.html");
}
