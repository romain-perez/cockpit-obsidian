// The little Markdown Jarvis uses, as data: the interface draws it with React, never as raw HTML. Pure: tested.

export type Inline =
  | { kind: "text"; text: string }
  | { kind: "bold"; text: string }
  | { kind: "code"; text: string }
  | { kind: "link"; text: string; href: string }
  | { kind: "note"; text: string; note: string };

export type Block =
  | { kind: "paragraph" | "heading"; lines: Inline[][] }
  | { kind: "list"; ordered: boolean; items: Inline[][] }
  | { kind: "code"; text: string };

const INLINE =
  /`([^`\n]+)`|\*\*([^*\n]+)\*\*|\[\[([^\]|\n]+)(?:\|([^\]\n]+))?\]\]|\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)|(https?:\/\/[^\s<>)]*[^\s<>).,;:!?])/g;

export function parseInline(text: string): Inline[] {
  const parts: Inline[] = [];
  let from = 0;
  for (const m of text.matchAll(INLINE)) {
    if (m.index > from) parts.push({ kind: "text", text: text.slice(from, m.index) });
    if (m[1]) parts.push({ kind: "code", text: m[1] });
    else if (m[2]) parts.push({ kind: "bold", text: m[2] });
    else if (m[3]) parts.push({ kind: "note", note: m[3].split("#")[0], text: m[4] ?? m[3] });
    else if (m[5]) parts.push({ kind: "link", text: m[5], href: m[6] });
    else parts.push({ kind: "link", text: m[7].replace(/^https?:\/\//, ""), href: m[7] });
    from = m.index + m[0].length;
  }
  if (from < text.length) parts.push({ kind: "text", text: text.slice(from) });
  return parts;
}

export function parseMarkdown(source: string): Block[] {
  const blocks: Block[] = [];
  let open = false; // the last block can still receive lines
  let code: string[] | null = null;
  for (const line of source.split("\n")) {
    if (/^\s*```/.test(line)) {
      if (code) blocks.push({ kind: "code", text: code.join("\n") });
      code = code ? null : [];
      open = false;
      continue;
    }
    if (code) {
      code.push(line);
      continue;
    }
    const last = open ? blocks.at(-1) : undefined;
    const heading = /^#{1,6}\s+(.*)/.exec(line);
    const item = /^\s*(?:([-*•])|\d+[.)])\s+(.*)/.exec(line);
    if (!line.trim()) open = false;
    else if (heading) {
      blocks.push({ kind: "heading", lines: [parseInline(heading[1].replace(/\*\*/g, ""))] });
      open = false;
    } else if (item) {
      const ordered = !item[1];
      if (last?.kind === "list" && last.ordered === ordered) last.items.push(parseInline(item[2]));
      else blocks.push({ kind: "list", ordered, items: [parseInline(item[2])] });
      open = true;
    } else if (last?.kind === "paragraph") last.lines.push(parseInline(line));
    else {
      blocks.push({ kind: "paragraph", lines: [parseInline(line)] });
      open = true;
    }
  }
  if (code) blocks.push({ kind: "code", text: code.join("\n") }); // never closed
  return blocks;
}

/** First words of an answer, without formatting (home tile). */
export function plainText(source: string): string {
  const inline = (parts: Inline[]) => parts.map((p) => p.text).join("");
  return parseMarkdown(source)
    .map((b) => (b.kind === "code" ? b.text : b.kind === "list" ? b.items.map(inline).join(", ") : b.lines.map(inline).join(" ")))
    .join(" ");
}
