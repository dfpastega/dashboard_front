import type { Device } from "./tokens";
import type { Direction, Message } from "./types";

export const maxBubble = (d: Device) => d.screen.width - d.sideGap;
export const textWidth = (d: Device) => maxBubble(d) - d.text.padLeft - d.text.padRight;

/** Mídia avulsa: ocupa a largura do balão; se passar da altura máxima, reduz mantendo a proporção. */
export function mediaBox(w: number, h: number, d: Device) {
  const ratio = w > 0 && h > 0 ? w / h : 1;
  const width = maxBubble(d), height = width / ratio;
  return height <= d.media.maxHeight ? { width, height } : { width: d.media.maxHeight * ratio, height: d.media.maxHeight };
}

/**
 * Largura do conteúdo e posição da hora.
 * - o balão encolhe até a linha mais longa (as larguras já incluem o espaço final da quebra, como no iOS);
 * - a hora divide a última linha se couber; senão ganha uma linha própria.
 */
export function fitText(lines: number[], timeWidth: number, d: Device, fill = false) {
  const max = textWidth(d);
  const longest = Math.max(0, ...lines);
  const needed = (lines.at(-1) ?? 0) + d.time.gap + timeWidth;
  const inline = needed <= max;
  return { width: fill ? max : Math.min(max, Math.max(longest, inline ? needed : timeWidth)), timeInline: inline };
}

export const sender = (m: Message): Direction | null => (m.type === "date" ? null : m.from);

/** Agrupa mensagens seguidas do mesmo lado: espaço menor entre elas e cauda só na última. */
export function arrange(messages: Message[], d: Device) {
  return messages.map((m, i) => {
    const prev = messages[i - 1], next = messages[i + 1];
    const gap = !prev ? 0 : m.type === "date" || prev.type === "date" ? d.gapDate : m.type === "typing" ? d.gapTyping : sender(prev) === sender(m) ? d.gapSameSender : d.gapOtherSender;
    return { message: m, gap, tail: sender(m) !== null && (!next || sender(next) !== sender(m)) };
  });
}

/** A cauda sai 5,67 pt para fora do balão. Curvas em relação ao canto inferior, x para dentro do balão. */
export const TAIL = 5.67;
function tailCurve(x: (v: number) => number, y: (v: number) => number) {
  return `C${x(13)} ${y(0)} ${x(9.8)} ${y(1.8)} ${x(7.4)} ${y(4)}C${x(4.4)} ${y(1.8)} ${x(0)} ${y(0)} ${x(-4.8)} ${y(0)}Q${x(-6.2)} ${y(0)} ${x(-5.3)} ${y(1.1)}C${x(-1.8)} ${y(4.6)} ${x(0)} ${y(8)} ${x(0)} ${y(13)}`;
}
const at = (side: Direction, w: number) => (v: number) => +(side === "in" ? v + TAIL : w - v).toFixed(2);

/** Só a cauda, para balões cuja altura depende do texto. Caixa de 24 × 22, para cobrir todo o canto arredondado. */
export function tailPath(side: Direction) {
  const x = at(side, 24 - TAIL), y = (v: number) => +(22 - v).toFixed(2);
  return `M${x(16.5)} ${y(0)}${tailCurve(x, y)}V0H${x(16.5)}Z`;
}
/** Contorno completo, para recortar mídia que chega até a cauda. A caixa tem w + TAIL de largura. */
export function bubblePath(w: number, h: number, r: number, side: Direction) {
  const R = Math.min(r, h / 2, w / 2), s = side === "in" ? 1 : 0;
  const x = at(side, w), y = (v: number) => +(h - v).toFixed(2);
  return `M${x(0)} ${R}A${R} ${R} 0 0 ${s} ${x(R)} 0H${x(w - R)}A${R} ${R} 0 0 ${s} ${x(w)} ${R}V${y(R)}A${R} ${R} 0 0 ${s} ${x(w - R)} ${y(0)}H${x(16.5)}${tailCurve(x, y)}Z`;
}

export function clock(s: number) {
  const t = Math.max(0, Math.round(s));
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`;
}

/** Onda estável por id, para mensagens sem amplitudes informadas. */
export function seededWave(id: string, bars: number) {
  let h = 2166136261;
  for (const c of id) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return Array.from({ length: bars }, (_, i) => {
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    const envelope = Math.max(0, Math.sin((i / bars) * Math.PI * 3 + (h & 1)));
    return envelope * (0.65 + ((h >>> 8) & 255) / 730);
  });
}
/** Ajusta qualquer quantidade de amplitudes ao número de barras. */
export function resample(wave: number[], bars: number) {
  if (!wave.length) return Array<number>(bars).fill(0);
  return Array.from({ length: bars }, (_, i) => {
    const a = Math.floor((i * wave.length) / bars), b = Math.max(a + 1, Math.floor(((i + 1) * wave.length) / bars));
    return Math.min(1, Math.max(0, ...wave.slice(a, b)));
  });
}
