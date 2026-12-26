// What Jarvis says out loud, from the text of his answer. Pure: tested.
import { parseMarkdown, type Inline } from "../../../shared/jarvis-markdown.ts";

/** Short sentences: the first one is heard sooner, and he can be interrupted quickly. */
const MAX_CHARS = 220;

function split(text: string): string[] {
  const out: string[] = [];
  for (const raw of text.match(/[^.!?…]+(?:[.!?…](?!\s|$)[^.!?…]*)*[.!?…]*["»)]*\s*/g) ?? []) {
    let sentence = raw.trim();
    while (sentence.length > MAX_CHARS) {
      const space = sentence.lastIndexOf(" ", MAX_CHARS);
      const at = space > MAX_CHARS / 2 ? space : MAX_CHARS;
      out.push(sentence.slice(0, at).trim());
      sentence = sentence.slice(at).trim();
    }
    if (/[\p{L}\p{N}]/u.test(sentence)) out.push(sentence);
  }
  return out;
}

const speakable = (parts: Inline[]): string =>
  parts
    .map((p) => (p.kind === "link" && p.href.endsWith(p.text) ? "le lien à l'écran" : p.text))
    .join("")
    .replace(/[\p{Extended_Pictographic}\u{FE0F}|]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();

export const spokenSentences = (answer: string): string[] =>
  parseMarkdown(answer).flatMap((block) => {
    if (block.kind === "code") return ["Le détail est à l'écran."];
    return (block.kind === "list" ? block.items : block.lines).flatMap((line) => split(speakable(line)));
  });
