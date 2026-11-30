// Turns the stylesheet of the web interface into one for an Obsidian tab (used when building the plugin):
// - every rule is scoped under `scope`, so nothing outside the Cockpit tab changes;
// - rules for the page itself (:root, html, body, #root) apply to the scope element;
// - sizes of the screen become sizes of the tab: vw/vh → cqw/cqh, width @media → @container.
// Pure: tested by test/obsidian-plugin.test.ts.

const PAGE_SELECTORS = [":root", "html", "body", "#root"];

/** Splits on `separator` outside of parentheses and brackets. */
function splitTopLevel(text: string, separator: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === "(" || c === "[") depth++;
    else if (c === ")" || c === "]") depth--;
    else if (c === separator && depth === 0) {
      parts.push(text.slice(start, i));
      start = i + 1;
    }
  }
  parts.push(text.slice(start));
  return parts;
}

/** One selector under the scope: page selectors become the scope itself. */
export function scopeSelector(selector: string, scope: string): string {
  const s = selector.trim();
  for (const page of PAGE_SELECTORS) {
    if (s === page) return scope;
    // ":root[data-x]", "body.dark .a"…: the page part becomes the scope
    if (s.startsWith(page) && /^[\s.[:>+~]/.test(s.slice(page.length)) && !(page === ":root" && s.startsWith(":root-")))
      return `${scope}${s.slice(page.length)}`;
  }
  return `${scope} ${s}`;
}

/** Top-level blocks of a stylesheet: { prelude, body } (comments removed). */
function blocks(css: string): { prelude: string; body: string }[] {
  const text = css.replace(/\/\*[\s\S]*?\*\//g, "");
  const result: { prelude: string; body: string }[] = [];
  let i = 0;
  while (i < text.length) {
    const open = text.indexOf("{", i);
    const semicolon = text.indexOf(";", i);
    if (open < 0) break;
    if (semicolon >= 0 && semicolon < open) {
      // statement without block (@import …;)
      const statement = text.slice(i, semicolon).trim();
      if (statement) result.push({ prelude: statement, body: "" });
      i = semicolon + 1;
      continue;
    }
    let depth = 1;
    let j = open + 1;
    for (; j < text.length && depth > 0; j++) {
      if (text[j] === "{") depth++;
      else if (text[j] === "}") depth--;
    }
    result.push({ prelude: text.slice(i, open).trim(), body: text.slice(open + 1, j - 1) });
    i = j;
  }
  return result;
}

const screenUnits = (text: string) => text.replace(/(\d*\.?\d+)v([wh])\b/g, "$1cq$2");

/** Scopes a whole stylesheet. */
export function scopeCss(css: string, scope: string): string {
  const out: string[] = [];
  for (const { prelude, body } of blocks(css)) {
    if (!body && prelude.startsWith("@")) {
      out.push(`${prelude};`);
    } else if (/^@(keyframes|font-face|property)\b/.test(prelude)) {
      out.push(`${prelude} {${body}}`);
    } else if (/^@media\b/.test(prelude)) {
      const condition = prelude.slice("@media".length).trim();
      const inner = scopeCss(body, scope);
      // conditions on the width of the screen become conditions on the width of the tab
      out.push(/\b(min|max)-width\b/.test(condition) ? `@container ${condition} {\n${inner}\n}` : `@media ${condition} {\n${inner}\n}`);
    } else if (prelude.startsWith("@")) {
      out.push(`${prelude} {\n${scopeCss(body, scope)}\n}`);
    } else {
      const selectors = splitTopLevel(prelude, ",").map((s) => scopeSelector(s, scope));
      out.push(`${selectors.join(",\n")} {${screenUnits(body)}}`);
    }
  }
  return out.join("\n");
}

/** Colors written as literals in the web stylesheet, and their "Hologramme" counterparts (warm and teal → night blue and cyan). */
export const HOLOGRAM_COLORS: Record<string, string> = {
  "rgba(242, 181, 140": "rgba(95, 212, 255", // peach accent
  "rgba(196, 120, 70": "rgba(40, 90, 150", // warm glow
  "rgba(64, 160, 150": "rgba(40, 140, 200", // teal glow
  "rgba(18, 41, 44": "rgba(10, 22, 36", // glass
  "rgba(14, 30, 33": "rgba(8, 18, 30",
  "rgba(8, 18, 20": "rgba(5, 12, 22",
  "rgba(5, 12, 14": "rgba(2, 6, 12",
  "#f2b58c": "#5fd4ff",
  "#2a1a10": "#031018",
  "#12292c": "#0b1a2b",
  "#0b1a1d": "#05080e",
  "#2b2018": "#06101b",
};

/** Replaces literal colors (case-insensitive for hex). */
export function recolor(css: string, colors: Record<string, string>): string {
  let result = css;
  for (const [from, to] of Object.entries(colors)) result = result.replace(new RegExp(from.replace(/[()]/g, "\\$&"), "gi"), to);
  return result;
}
