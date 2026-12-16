import { useMemo, type CSSProperties, type ReactNode } from "react";
import "./engine.css";
import { EngineContext, useEngine, type Engine } from "./context";
import { emojiOnly, parseInline, parseText, splitEmoji } from "./format";
import { Forward, Link, List, Reply as ReplyIcon } from "./icons";
import { arrange, maxBubble, tailPath } from "./layout";
import { AudioFile, Frame, MediaBubble, Voice } from "./media";
import { Rich, TextBody, Time } from "./text";
import { iphone17pro, themes, type Device, type Palette, type ThemeName } from "./tokens";
import type { CarouselMessage, Direction, Message, Reply } from "./types";

/** Todas as medidas e cores viram variáveis CSS: trocar o token muda o render inteiro. */
export function cssVars(d: Device, p: Palette): CSSProperties {
  const px = (n: number) => `${n}px`;
  return {
    "--wm-max": px(maxBubble(d)), "--wm-margin": px(d.margin), "--wm-radius": px(d.radius), "--wm-gap": px(d.gapSameSender),
    "--wm-size": px(d.text.size), "--wm-line": px(d.text.line), "--wm-track": px(d.text.tracking), "--wm-emoji": `${d.emoji.scale}em`,
    "--wm-pad-left": px(d.text.padLeft), "--wm-pad-right": px(d.text.padRight), "--wm-pad-top": px(d.text.padTop),
    "--wm-time-size": px(d.time.size), "--wm-time-track": px(d.time.tracking), "--wm-time-right": px(d.time.right), "--wm-time-base": px(d.time.baseline),
    "--wm-button-h": px(d.button.height), "--wm-button-size": px(d.button.size), "--wm-sep": px(d.button.separator), "--wm-icon-gap": px(d.button.iconGap),
    "--wm-card-gap": px(d.card.gap), "--wm-card-media": px(d.card.mediaHeight), "--wm-card-top": px(d.card.padTop), "--wm-card-bottom": px(d.card.padBottom),
    "--wm-voice-h": px(d.voice.height), "--wm-audio-h": px(d.audio.height), "--wm-typing-w": px(d.typing.width), "--wm-typing-h": px(d.typing.height),
    ...Object.fromEntries(Object.entries(p).filter(([, v]) => typeof v === "string").map(([k, v]) => [`--wm-${k.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`, v])),
  } as CSSProperties;
}

const Tail = ({ from }: { from: Direction }) => <svg className="wm-tail" width="24" height="22" aria-hidden><path d={tailPath(from)} fill="currentColor" /></svg>;
const Bubble = ({ from, tail, children, className = "" }: { from: Direction; tail: boolean; children: ReactNode; className?: string }) => (
  <div className={`wm-bubble ${className}`} data-m="bubble">{tail && <Tail from={from} />}{children}</div>
);
function Buttons({ items, disabled, onPick }: { items: Reply[]; disabled?: boolean; onPick: (r: Reply) => void }) {
  return items.map((b) => (
    <button type="button" key={b.id} className="wm-button" data-m="button" disabled={disabled} onClick={() => onPick(b)}><ReplyIcon /><span><Rich nodes={splitEmoji(b.title)} /></span></button>
  ));
}

function Carousel({ m, tail }: { m: CarouselMessage; tail: boolean }) {
  const { onReply } = useEngine();
  return (
    <div className="wm-carousel" role="group" aria-label="Carrossel">
      {m.cards.map((c, i) => (
        <Bubble key={i} from={m.from} tail={tail && i === 0} className="wm-card">
          <div className="wm-card__media" data-m="card-media"><Frame media={c.header} caption={c.text} /></div>
          <div className="wm-card__text">{c.text && <CardText text={c.text} />}</div>
          <Buttons items={c.buttons} onPick={(r) => onReply?.(m, r)} />
        </Bubble>
      ))}
    </div>
  );
}
const CardText = ({ text }: { text: string }) => parseText(text).map((n, i) => <p key={i}>{n.length ? <Rich nodes={n} /> : <br />}</p>);

function Body({ m, tail }: { m: Message; tail: boolean }) {
  const { onReply, onList, device } = useEngine();
  if (m.type === "date") return <div className="wm-date" data-m="date">{m.label}</div>;
  if (m.type === "typing") return <Bubble from="in" tail={tail} className="wm-typing"><span role="status" aria-label="digitando"><i /><i /><i /></span></Bubble>;
  const time = <Time time={m.time} status={m.status} from={m.from} />;
  switch (m.type) {
    case "text": {
      const big = m.quote || m.linkPreview ? 0 : emojiOnly(m.text);
      if (big === 1) return <div className="wm-big" data-m="big"><span>{m.text.trim()}</span><div data-m="chip">{time}</div></div>;
      return (
        <Bubble from={m.from} tail={tail} className={big ? "is-emoji" : ""}>
          {m.quote && <div className="wm-quote"><b>{m.quote.author}</b><span><Rich nodes={parseInline(m.quote.text)} /></span></div>}
          {m.linkPreview && <div className="wm-preview" data-m="preview"><b>{m.linkPreview.title}</b><p>{m.linkPreview.description}</p><span><Link />{m.linkPreview.host}</span></div>}
          <TextBody text={m.text} time={time} fill={!!m.linkPreview} />
        </Bubble>
      );
    }
    case "image":
    case "video": {
      const media = m.type === "image" ? { type: "image" as const, ...m.image } : { type: "video" as const, ...m.video };
      if (!m.caption) return <div className="wm-row"><MediaBubble media={media} from={m.from} tail={tail} time={time} /><span className="wm-forward" aria-hidden><Forward /></span></div>;
      return <Bubble from={m.from} tail={tail} className="has-caption"><MediaBubble media={media} from={m.from} attached caption={m.caption} /><TextBody text={m.caption} time={time} fill /></Bubble>;
    }
    case "voice": return <Bubble from={m.from} tail={tail} className="is-wide"><Voice m={m} time={time} /></Bubble>;
    case "audio": return <Bubble from={m.from} tail={tail} className="is-wide"><AudioFile m={m} time={time} /></Bubble>;
    case "buttons": return <Bubble from={m.from} tail={tail} className="is-wide">{m.header && <MediaBubble media={m.header} from={m.from} attached caption={m.text} />}<TextBody text={m.text} time={time} fill extra={device.button.bodyExtra} /><Buttons items={m.buttons} disabled={m.answered} onPick={(r) => onReply?.(m, r)} /></Bubble>;
    case "list": return <Bubble from={m.from} tail={tail} className="is-wide">{m.header && <b className="wm-list-title">{m.header}</b>}<TextBody text={m.text} time={time} fill extra={device.button.bodyExtra} /><button type="button" className="wm-button" data-m="button" onClick={() => onList?.(m)}><List /><span><Rich nodes={splitEmoji(m.button)} /></span></button></Bubble>;
    case "carousel": return <><Bubble from={m.from} tail={false}><TextBody text={m.text} time={time} /></Bubble><Carousel m={m} tail={tail} /></>;
  }
}

export interface ChatProps extends Omit<Engine, "device"> {
  messages: Message[];
  theme?: ThemeName | Palette;
  device?: Device;
  /** Destaca uma mensagem (uso em editores). */
  selectedId?: string;
  className?: string;
  style?: CSSProperties;
}
/** A conversa, sem a moldura do aparelho. */
export function Chat({ messages, theme = "dark", device = iphone17pro, avatars, onReply, onList, onOpen, selectedId, className = "", style }: ChatProps) {
  const palette = typeof theme === "string" ? themes[theme] : theme;
  const engine = useMemo(() => ({ device, avatars, onReply, onList, onOpen }), [device, avatars, onReply, onList, onOpen]);
  return (
    <EngineContext value={engine}>
      <div className={`wm wm-chat ${className}`} style={{ ...cssVars(device, palette), ...style }}>
        {arrange(messages, device).map(({ message: m, gap, tail }) => (
          <div key={m.id} data-id={m.id} className={`wm-item ${m.type === "date" ? "" : `is-${m.from}`} ${m.id === selectedId ? "is-selected" : ""}`} style={{ marginTop: gap }}><Body m={m} tail={tail} /></div>
        ))}
      </div>
    </EngineContext>
  );
}
