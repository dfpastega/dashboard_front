import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from "react";
import "./phone.css";
import { Chat, cssVars, type ChatProps } from "./chat";
import { Back, Camera, Mic, Pause, Play, Plus, Sticker } from "./icons";
import { useDragScroll } from "./drag";
import { clock } from "./layout";
import { iphone17pro, themes, type Device } from "./tokens";
import type { CardHeader, ListMessage } from "./types";

/** Desenho próprio, sem os ícones do papel de parede do WhatsApp. */
const doodle = (() => {
  const shapes = [
    "M8 22l9-14 1 9h8l-10 14 0-9z", "M60 12a9 9 0 1 1-.1 0M57 18h.1M63 18h.1M56 23c2 3 6 3 8 0", "M100 10h20v15h-11l-6 5v-5h-3z",
    "M150 12l3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1z", "M12 62h18v22H12zM12 68h18M16 58v6M26 58v6", "M62 60c5-8 15 0 0 14-15-14-5-22 0-14z",
    "M98 62h22M98 70h16M98 78h20", "M146 60h18l-3 20h-12zM164 64h5v8h-6", "M10 118a12 8 0 0 1 24 0zM22 118v10c0 4-5 4-5 0",
    "M54 112l16-6v16M54 112v14M54 126a4 3 0 1 1-.1-3M70 122a4 3 0 1 1-.1-3", "M96 108l24 6-12 4-5 11z", "M152 106a10 10 0 1 0 8 16 9 9 0 0 1-8-16z",
    "M42 40h.1M82 44h6M85 41v6M132 42a3 3 0 1 1-.1 0M44 94a3 3 0 1 1-.1 0M84 96l5 5M89 96l-5 5M134 92h.1M40 136h6M130 138a3 3 0 1 1-.1 0",
  ];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="176" height="146" fill="none" stroke="#000" stroke-width="1.1" stroke-linecap="round" stroke-linejoin="round">${shapes.map((d, i) => `<path d="${d}" ${i < 12 ? `transform="rotate(${((i * 37) % 40) - 20} ${22 + (i % 4) * 45} ${20 + Math.floor(i / 4) * 50})"` : ""}/>`).join("")}</svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
})();

const StatusBar = ({ time, low }: { time: string; low: boolean }) => (
  <div className={`wp-status ${low ? "is-low" : ""}`} aria-hidden>
    <b>{time}</b>
    <svg width="79" height="14" viewBox="0 0 79 14" fill="currentColor">
      <rect x="0" y="8.5" width="3.3" height="4.5" rx="1" /><rect x="5.2" y="6" width="3.3" height="7" rx="1" /><rect x="10.4" y="3.3" width="3.3" height="9.7" rx="1" /><rect x="15.6" y=".5" width="3.3" height="12.5" rx="1" />
      <path d="M34.5 13 31.7 10a4 4 0 0 1 5.6 0ZM29.6 7.9a7 7 0 0 1 9.8 0M26.9 5a10.8 10.8 0 0 1 15.2 0" stroke="currentColor" strokeWidth="1.8" fillOpacity="1" fill="none" /><path d="M34.5 13 31.7 10a4 4 0 0 1 5.6 0Z" />
      <rect x="51" y=".5" width="25" height="13" rx="4" /><path d="M77.3 5v4c1-.3 1.6-1.1 1.6-2s-.6-1.7-1.6-2Z" opacity=".5" />
    </svg>
  </div>
);

function Viewer({ media, caption, title, onClose }: { media: CardHeader; caption?: string; title: string; onClose: () => void }) {
  const video = useRef<HTMLVideoElement>(null), back = useRef<HTMLButtonElement>(null);
  const [t, setT] = useState({ at: 0, total: 0, on: false });
  const sync = () => { const v = video.current; if (v) setT({ at: v.currentTime, total: v.duration || 0, on: !v.paused }); };
  useEffect(() => {
    back.current?.focus();
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    addEventListener("keydown", esc);
    return () => removeEventListener("keydown", esc);
  }, [onClose]);
  const toggle = () => { const v = video.current; if (v) v.paused ? void v.play().catch(() => {}) : v.pause(); };
  return (
    <div className="wp-viewer" role="dialog" aria-modal="true" aria-label={media.type === "video" ? "Vídeo" : "Imagem"}>
      <button ref={back} type="button" className="wp-round wp-viewer__back" aria-label="Voltar" onClick={onClose}><Back /></button>
      <div className="wp-viewer__title">{title}</div>
      {media.type === "video" && (
        <div className="wp-viewer__bar"><span>{clock(t.at)}</span><input type="range" aria-label="Posição do vídeo" min={0} max={t.total || 1} step={0.05} value={t.at} onChange={(e) => { if (video.current) video.current.currentTime = +e.target.value; }} /><span>-{clock(t.total - t.at)}</span></div>
      )}
      {media.type === "video"
        ? <video ref={video} src={media.src} autoPlay playsInline onTimeUpdate={sync} onPlay={sync} onPause={sync} onLoadedMetadata={sync} onClick={toggle} />
        : <img src={media.src} alt="" />}
      {caption && <p>{caption}</p>}
      {media.type === "video" && <button type="button" className="wp-round wp-viewer__toggle" aria-label={t.on ? "Pausar" : "Reproduzir"} onClick={toggle}>{t.on ? <Pause size={22} /> : <Play size={22} />}</button>}
    </div>
  );
}

/** Lista aberta, subindo do rodapé. Desenho aproximado: falta print. */
function Sheet({ m, onPick, onClose }: { m: ListMessage; onPick: (i: number) => void; onClose: () => void }) {
  const close = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    close.current?.focus();
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    addEventListener("keydown", esc);
    return () => removeEventListener("keydown", esc);
  }, [onClose]);
  return (
    <div className="wp-sheet" role="dialog" aria-modal="true" aria-label={m.button}>
      <div><header><button ref={close} type="button" aria-label="Fechar" onClick={onClose}>✕</button><b>{m.button}</b></header>
        <ul>{m.items.map((x, i) => <li key={x.id}><button type="button" onClick={() => onPick(i)}><span>{x.title}{x.description && <small>{x.description}</small>}</span><i /></button></li>)}</ul></div>
    </div>
  );
}

export interface PhoneProps extends ChatProps {
  /** A foto do contato também aparece nos áudios que ele envia. */
  contact: { name: string; subtitle?: string; avatar?: ReactNode };
  /** Foto de quem segura o celular, nos áudios enviados. */
  me?: ReactNode;
  onContact?: () => void;
  clock?: string;
  /** Teclado aberto: reduz a área visível da conversa. */
  keyboard?: boolean;
  scrollRef?: RefObject<HTMLDivElement | null>;
}
/** Alturas fixas da moldura. O teclado foi medido em IMG_2617 (300 pt com 34 de faixa inferior). */
const foot = (d: Device) => d.safe.bottom + 48, keys = (d: Device) => d.safe.bottom + 266;
/** Área da conversa não coberta pelo cabeçalho nem pelo campo de mensagem, em pontos. */
export const visibleArea = (d: Device, keyboard = false) => ({ top: d.safe.top + 44, bottom: d.screen.height - (keyboard ? keys(d) + 49 : foot(d)) });

const Keyboard = () => (
  <div className="wp-keyboard" aria-hidden>
    {["qwertyuiop", "asdfghjkl", "zxcvbnm"].map((row) => <div key={row}>{[...row].map((k) => <i key={k}>{k}</i>)}</div>)}
    <div><i>123</i><i className="is-space" /><i>↵</i></div>
  </div>
);
/** Tela completa: barra de status, cabeçalho, conversa rolável e campo de mensagem. */
export function Phone({ contact, me, onContact, clock: now = "9:41", messages, theme = "dark", device = iphone17pro, onOpen, onList, keyboard = false, scrollRef, ...chat }: PhoneProps) {
  const palette = typeof theme === "string" ? themes[theme] : theme;
  const [open, setOpen] = useState<{ media: CardHeader; caption?: string } | null>(null);
  const [list, setList] = useState<ListMessage | null>(null);
  const own = useRef<HTMLDivElement>(null), scroll = scrollRef ?? own;
  const atEnd = useRef(true);
  const show = useMemo(() => onOpen ?? ((media: CardHeader, caption?: string) => setOpen({ media, caption })), [onOpen]);
  const close = useMemo(() => () => { setOpen(null); setList(null); }, []);
  const face = contact.avatar ?? contact.name.slice(0, 1);
  const avatars = useMemo(() => ({ in: <span className="wp-face">{face}</span>, out: me }), [face, me]);
  useDragScroll(scroll);
  const last = messages.at(-1)?.id;
  // Mensagem nova no fim: vai até ela. Se já estava no fim, continua lá quando algo cresce.
  useLayoutEffect(() => { scroll.current?.scrollTo({ top: scroll.current.scrollHeight }); }, [last, scroll]);
  useEffect(() => {
    const el = scroll.current!;
    const note = () => { atEnd.current = el.scrollTop + el.clientHeight >= el.scrollHeight - 4; };
    const watch = new ResizeObserver(() => { if (atEnd.current) el.scrollTop = el.scrollHeight; });
    watch.observe(el); watch.observe(el.firstElementChild!);
    el.addEventListener("scroll", note, { passive: true });
    return () => { watch.disconnect(); el.removeEventListener("scroll", note); };
  }, [scroll]);
  const style = { ...cssVars(device, palette), width: device.screen.width, height: device.screen.height, "--wp-top": `${device.safe.top}px`, "--wp-foot": `${foot(device)}px`, "--wp-keys": `${keys(device)}px`, "--wp-doodle": doodle } as CSSProperties;
  return (
    <div className={`wm wp ${keyboard ? "has-keyboard" : ""}`} style={style}>
      <div className="wp-wall" />
      <div className="wp-scroll" ref={scroll} tabIndex={0} aria-label="Conversa" inert={!!open || !!list}><Chat avatars={avatars} {...chat} messages={messages} theme={palette} device={device} onOpen={show} onList={onList ?? setList} /></div>
      <div className="wp-fade" />
      <StatusBar time={now} low={device.safe.top < 40} />
      <div className="wp-round wp-back" aria-hidden><Back /></div>
      <div className="wp-contact" onClick={onContact}><span className="wp-avatar">{face}</span><span><b>{contact.name}</b>{contact.subtitle && <small>{contact.subtitle}</small>}</span></div>
      <div className="wp-composer" aria-hidden><Plus /><span className="wp-field"><Sticker /></span><Camera /><span className="wp-mic"><Mic scale={0.85} /></span></div>
      {keyboard && <Keyboard />}
      {list && <Sheet m={list} onClose={close} onPick={(i) => { setList(null); chat.onReply?.(list, list.items[i]!); }} />}
      {open && <Viewer {...open} title={contact.name} onClose={close} />}
    </div>
  );
}
