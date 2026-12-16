/** Formatação inline do WhatsApp: *negrito* _itálico_ ~riscado~ `código` ```mono``` e links. */
export type Node =
  | { type: "text" | "emoji" | "code"; value: string }
  | { type: "link"; value: string; href: string }
  | { type: "bold" | "italic" | "strike"; children: Node[] };

const MARK = { "*": "bold", _: "italic", "~": "strike" } as const;
const word = /[\p{L}\p{N}]/u;
const url = /(?:https?:\/\/|www\.)[^\s<>"]*[^\s<>".,!?;:)\]'*_~]\/?/giu;
const emoji = new RegExp("\\p{RGI_Emoji}", "gv");

/** Texto sem formatação, separando só os emojis (rótulos de botão). */
export function splitEmoji(s: string): Node[] {
  const out: Node[] = [];
  let at = 0;
  for (const m of s.matchAll(emoji)) {
    if (m.index > at) out.push({ type: "text", value: s.slice(at, m.index) });
    out.push({ type: "emoji", value: m[0] });
    at = m.index + m[0].length;
  }
  if (at < s.length) out.push({ type: "text", value: s.slice(at) });
  return out;
}

/** Um marcador só vale colado ao conteúdo e sem letra ou número do lado de fora. */
function closing(s: string, i: number) {
  const c = s[i]!;
  if (word.test(s[i - 1] ?? "") || !s[i + 1] || /\s/.test(s[i + 1]!) || s[i + 1] === c) return -1;
  for (let j = i + 2; j < s.length; j++)
    if (s[j] === c && !/\s/.test(s[j - 1]!) && !word.test(s[j + 1] ?? "")) return j;
  return -1;
}

export function parseInline(s: string): Node[] {
  const links = new Map([...s.matchAll(url)].map((m) => [m.index, m[0]]));
  const out: Node[] = [];
  let buf = "";
  const flush = () => { if (buf) out.push(...splitEmoji(buf)); buf = ""; };
  for (let i = 0; i < s.length; ) {
    const link = links.get(i);
    if (link) {
      flush();
      out.push({ type: "link", value: link, href: /^http/i.test(link) ? link : `https://${link}` });
      i += link.length;
      continue;
    }
    const fence = s.startsWith("```", i) ? "```" : s[i] === "`" ? "`" : "";
    if (fence) {
      const end = s.indexOf(fence, i + fence.length);
      if (end > i + fence.length) {
        flush();
        out.push({ type: "code", value: s.slice(i + fence.length, end) });
        i = end + fence.length;
        continue;
      }
    }
    const c = s[i]!;
    if (c in MARK) {
      const end = closing(s, i);
      if (end > 0) {
        flush();
        out.push({ type: MARK[c as keyof typeof MARK], children: parseInline(s.slice(i + 1, end)) });
        i = end + 1;
        continue;
      }
    }
    buf += c;
    i++;
  }
  flush();
  return out;
}
/** Uma entrada por linha digitada. */
export const parseText = (s: string) => s.split("\n").map(parseInline);

/** De 1 a 3 emojis sozinhos são exibidos grandes; retorna a quantidade, ou 0. */
export function emojiOnly(s: string) {
  const t = s.trim(), found = t.match(emoji) ?? [];
  return found.length && found.length <= 3 && found.join("") === t.replace(/\s/g, "") ? found.length : 0;
}
