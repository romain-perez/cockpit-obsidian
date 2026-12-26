// Pure helpers of the Obsidian plugin (no Obsidian, no React): tested by test/obsidian-plugin.test.ts.

/** Note path (without ".md") of an obsidian://open link, or null if the link is for another vault or is not a note link. */
export function notePathFromLink(link: string, vaultName: string): string | null {
  if (!link.startsWith("obsidian://open?")) return null;
  const params = new URLSearchParams(link.slice("obsidian://open?".length));
  const file = params.get("file");
  if (!file || params.get("vault") !== vaultName) return null;
  return file;
}

/** Where a non-note link of the interface goes: web pages as they are, server pages ("/api/…") on the server, nothing else. */
export function resolveExternalLink(href: string, serverUrl: string): string | null {
  if (/^https?:\/\//.test(href)) return href;
  if (href.startsWith("/")) return `${serverUrl}${href}`;
  return null;
}
