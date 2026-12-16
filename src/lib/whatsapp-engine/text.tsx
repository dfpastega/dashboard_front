import { Fragment, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { useEngine } from "./context";
import { parseText, type Node } from "./format";
import { Ticks } from "./icons";
import { fitText, textWidth } from "./layout";
import type { Direction, Status } from "./types";

const TAG = { bold: "strong", italic: "em", strike: "s" } as const;
export function Rich({ nodes }: { nodes: Node[] }): ReactNode {
  return nodes.map((n, i) => {
    switch (n.type) {
      case "text": return <Fragment key={i}>{n.value}</Fragment>;
      case "emoji": return <span key={i} className="wm-emoji">{n.value}</span>;
      case "code": return <code key={i}>{n.value}</code>;
      case "link": {
        // O iOS quebra depois de "https://" e mantém o domínio inteiro na linha seguinte.
        const at = n.value.indexOf("//") + 2, cut = at > 1 ? at : 0;
        return <a key={i} href={n.href} target="_blank" rel="noreferrer noopener">{n.value.slice(0, cut)}{cut > 0 && <wbr />}<span>{n.value.slice(cut)}</span></a>;
      }
      default: { const T = TAG[n.type]; return <T key={i}><Rich nodes={n.children} /></T>; }
    }
  });
}

export function Time({ time, status, from }: { time: string; status?: Status; from: Direction }) {
  return (
    <span className="wm-time">
      <span>{time}</span>
      {from === "out" && <span className={`wm-ticks ${status === "read" ? "is-read" : ""}`} role="img" aria-label={{ sent: "enviada", delivered: "entregue", read: "lida" }[status ?? "delivered"]}><Ticks single={status === "sent"} /></span>}
    </span>
  );
}

/** Linhas visuais de um parágrafo, a partir da geometria real do navegador. */
function readLines(paragraphs: Iterable<Element>, scale: number): number[] {
  const lines: number[] = [];
  for (const p of paragraphs) {
    const left = p.getBoundingClientRect().left, range = document.createRange();
    range.selectNodeContents(p);
    const rows: { mid: number; right: number }[] = [];
    for (const r of range.getClientRects()) {
      const mid = r.top + r.height / 2, row = rows.find((x) => Math.abs(x.mid - mid) < 9 * scale);
      if (row) row.right = Math.max(row.right, r.right);
      else rows.push({ mid, right: r.right });
    }
    rows.sort((a, b) => a.mid - b.mid).forEach((r) => lines.push((r.right - left) / scale));
  }
  return lines;
}

/** Texto com a hora encaixada. `fill`: balão na largura máxima (botões, prévia de link). */
export function TextBody({ text, time, fill, extra = 0 }: { text: string; time: ReactNode; fill?: boolean; extra?: number }) {
  const { device } = useEngine();
  const body = useRef<HTMLDivElement>(null), clock = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState({ width: textWidth(device), timeInline: true });
  useLayoutEffect(() => {
    // Com `transform: scale` no aparelho, a geometria lida vem reduzida.
    const scale = body.current!.getBoundingClientRect().width / textWidth(device) || 1;
    const next = fitText(readLines(body.current!.children, scale), clock.current!.getBoundingClientRect().width / scale, device, fill);
    setFit((f) => (Math.abs(f.width - next.width) < 0.01 && f.timeInline === next.timeInline ? f : next));
  }, [text, time, fill, device]);
  return (
    <div className="wm-text" style={{ width: fit.width, paddingBottom: device.text.padBottom + extra + (fit.timeInline ? 0 : device.time.ownRow) }}>
      {/* A largura de quebra é sempre a máxima: encolher o balão não pode requebrar o texto. */}
      <div ref={body} style={{ width: textWidth(device) }}>
        {parseText(text).map((nodes, i, all) => <p key={i} style={i < all.length - 1 && nodes.length && nodes.every((n) => n.type === "emoji") ? { lineHeight: `${device.text.emojiLine}px` } : undefined}>{nodes.length ? <Rich nodes={nodes} /> : <br />}</p>)}
      </div>
      <div ref={clock} className="wm-clock">{time}</div>
    </div>
  );
}
