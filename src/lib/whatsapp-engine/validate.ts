import type { Message } from "./types";

export interface Issue { id: string; level: "error" | "warning"; message: string }
const chars = (s: string) => [...s].length;

/** Limites documentados da Cloud API e recursos que são só simulação. */
export function validate(messages: Message[]): Issue[] {
  const out: Issue[] = [];
  const seen = new Set<string>();
  for (const m of messages) {
    const add = (level: Issue["level"], message: string) => out.push({ id: m.id, level, message });
    if (seen.has(m.id)) add("error", `id repetido: "${m.id}".`);
    seen.add(m.id);
    if (m.type === "date" || m.type === "typing" || m.from === "out") continue;
    const titles = (b: { title: string }[]) => b.forEach((x) => !x.title.trim() ? add("error", "Há um botão sem texto.") : chars(x.title) > 20 && add("error", `Botão "${x.title}" passa de 20 caracteres.`));
    if (m.type === "text" && !m.text.trim()) add("error", "A mensagem está sem texto.");
    if (m.type === "text" && chars(m.text) > 4096) add("error", "Texto passa de 4.096 caracteres.");
    if ((m.type === "image" || m.type === "video") && chars(m.caption ?? "") > 1024) add("error", "Legenda passa de 1.024 caracteres.");
    if (m.type === "video" && m.video.poster) add("warning", "Thumbnail do vídeo é só simulação: a Cloud API não documenta esse campo.");
    if (m.type === "buttons") {
      if (m.buttons.length < 1 || m.buttons.length > 3) add("error", "Use de 1 a 3 botões de resposta.");
      if (!m.text.trim()) add("error", "Mensagem com botão precisa de texto.");
      if (m.header?.type === "video" && m.header.poster) add("warning", "Thumbnail do vídeo é só simulação: a Cloud API não documenta esse campo.");
      if (chars(m.text) > 1024) add("error", "Texto com botões passa de 1.024 caracteres.");
      titles(m.buttons);
    }
    if (m.type === "list") {
      if (!m.text.trim()) add("error", "A lista precisa de texto.");
      if (chars(m.text) > 4096) add("error", "Texto da lista passa de 4.096 caracteres.");
      if (m.items.length < 1 || m.items.length > 10) add("error", "A lista aceita de 1 a 10 opções.");
      if (!m.button.trim() || chars(m.button) > 20) add("error", "O botão da lista precisa ter de 1 a 20 caracteres.");
      if (chars(m.header ?? "") > 60) add("error", "Título da lista passa de 60 caracteres.");
      for (const x of m.items) {
        if (!x.title.trim()) add("error", "Há uma opção sem texto.");
        if (chars(x.title) > 24) add("error", `Opção "${x.title}" passa de 24 caracteres.`);
        if (chars(x.description ?? "") > 72) add("error", `Descrição de "${x.title}" passa de 72 caracteres.`);
      }
    }
    if (m.type === "carousel") {
      if (m.cards.length < 2 || m.cards.length > 10) add("error", "O carrossel aceita de 2 a 10 cards.");
      if (new Set(m.cards.map((c) => c.header.type)).size > 1) add("error", "Todos os cards precisam do mesmo tipo de mídia.");
      if (new Set(m.cards.map((c) => c.buttons.length)).size > 1) add("error", "Todos os cards precisam da mesma quantidade de botões.");
      m.cards.forEach((c, i) => {
        if (chars(c.text ?? "") > 160) add("error", `Texto do card ${i + 1} passa de 160 caracteres.`);
        if ((c.text ?? "").split("\n").length > 3) add("warning", `Texto do card ${i + 1} tem mais de 2 quebras de linha: o StormBot recusa esse carrossel.`);
        if (c.header.type === "video" && c.header.poster) add("warning", `Thumbnail do card ${i + 1} é só simulação.`);
        titles(c.buttons);
      });
    }
  }
  return out;
}
