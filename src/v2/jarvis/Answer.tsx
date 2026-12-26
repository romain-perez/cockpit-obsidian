// An answer of Jarvis, formatted.
import { Fragment } from "react";
import { useConfig } from "../../config.tsx";
import { parseMarkdown, type Inline } from "../../../shared/jarvis-markdown.ts";

function Parts({ parts }: { parts: Inline[] }) {
  const { vaultName } = useConfig();
  return parts.map((p, i) => {
    if (p.kind === "bold") return <strong key={i}>{p.text}</strong>;
    if (p.kind === "code") return <code key={i}>{p.text}</code>;
    if (p.kind === "text") return <Fragment key={i}>{p.text}</Fragment>;
    const href = p.kind === "link" ? p.href : `obsidian://open?vault=${encodeURIComponent(vaultName)}&file=${encodeURIComponent(p.note)}`;
    return (
      <a key={i} href={href} {...(p.kind === "link" ? { target: "_blank", rel: "noreferrer" } : {})}>
        {p.text}
      </a>
    );
  });
}

export function Answer({ text }: { text: string }) {
  return parseMarkdown(text).map((block, i) => {
    if (block.kind === "code") return <pre key={i}>{block.text}</pre>;
    if (block.kind === "list") {
      const items = block.items.map((item, j) => (
        <li key={j}>
          <Parts parts={item} />
        </li>
      ));
      return block.ordered ? <ol key={i}>{items}</ol> : <ul key={i}>{items}</ul>;
    }
    return (
      <p key={i} className={block.kind}>
        {block.lines.map((line, j) => (
          <Fragment key={j}>
            {j > 0 && <br />}
            <Parts parts={line} />
          </Fragment>
        ))}
      </p>
    );
  });
}
