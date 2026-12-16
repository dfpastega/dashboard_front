import { useEffect, useRef, useState, type ReactNode } from "react";
import { useEngine } from "./context";
import { Mic, Note, Pause, Play } from "./icons";
import { bubblePath, clock, maxBubble, mediaBox, resample, seededWave, TAIL } from "./layout";
import type { AudioMessage, CardHeader, Direction, VoiceMessage } from "./types";

/** Imagem ou quadro do vídeo, com corte central. */
export function Frame({ media, caption }: { media: CardHeader; caption?: string }) {
  const { onOpen, device } = useEngine();
  const video = media.type === "video";
  return (
    <button type="button" className="wm-frame" aria-label={video ? "Reproduzir vídeo" : "Abrir imagem"} onClick={() => onOpen?.(media, caption)}>
      {video && !media.poster
        ? <video src={`${media.src}#t=0.001`} preload="auto" muted playsInline tabIndex={-1} />
        : <img src={video ? media.poster : media.src} alt="" draggable={false} />}
      {video && <span className="wm-play" style={{ width: device.play, height: device.play }}><Play size={21} /></span>}
    </button>
  );
}

/** `attached`: mídia no topo de um balão com texto; ocupa a largura toda e só arredonda em cima. */
export function MediaBubble({ media, from, tail = false, time, caption, attached }: { media: CardHeader; from: Direction; tail?: boolean; time?: ReactNode; caption?: string; attached?: boolean }) {
  const { device } = useEngine();
  const box = mediaBox(media.width, media.height, device);
  const width = attached ? maxBubble(device) : box.width, height = box.height;
  const reach = tail && !attached;
  return (
    <div className="wm-media" data-m="media" style={{ width, height }}>
      <div className="wm-media__clip" style={reach
        ? { width: width + TAIL, [from === "in" ? "left" : "right"]: -TAIL, clipPath: `path("${bubblePath(width, height, device.radius, from)}")` }
        : { width, left: 0, borderRadius: attached ? `${device.radius}px ${device.radius}px 0 0` : device.radius }}>
        <Frame media={media} caption={caption} />
        {time && <i className="wm-media__shade" />}
      </div>
      {time && <div className="wm-clock is-over">{time}</div>}
    </div>
  );
}

/** Um áudio de cada vez em toda a página, como no aparelho. */
let playing: HTMLAudioElement | null = null;
function useAudio(src: string | undefined, duration: number) {
  const ref = useRef<HTMLAudioElement | null>(null);
  const [on, setOn] = useState(false), [at, setAt] = useState(0), [total, setTotal] = useState(duration);
  useEffect(() => {
    setAt(0); setOn(false); setTotal(duration);
    if (!src) { ref.current = null; return; }
    const a = (ref.current = new Audio(src));
    a.preload = "metadata";
    let frame = 0;
    const tick = () => { setAt(a.currentTime); frame = requestAnimationFrame(tick); };
    a.onplay = () => { setOn(true); tick(); };
    a.onpause = () => { setOn(false); cancelAnimationFrame(frame); };
    a.onended = () => setAt(0);
    a.onloadedmetadata = () => { if (Number.isFinite(a.duration)) setTotal(a.duration); };
    return () => { a.pause(); cancelAnimationFrame(frame); a.removeAttribute("src"); if (playing === a) playing = null; };
  }, [src, duration]);
  return {
    on, at, total, progress: total ? Math.min(1, at / total) : 0,
    toggle() {
      const a = ref.current;
      if (!a) return;
      if (!a.paused) return a.pause();
      if (playing !== a) playing?.pause();
      playing = a;
      void a.play().catch(() => setOn(false));
    },
    seek(p: number) { if (ref.current) { ref.current.currentTime = p * total; setAt(p * total); } },
  };
}
const label = (a: ReturnType<typeof useAudio>, duration: number) => clock(a.on || a.at ? a.at : duration);
const Seek = ({ a }: { a: ReturnType<typeof useAudio> }) => (
  <input type="range" className="wm-seek" aria-label="Posição do áudio" min={0} max={1} step={0.01} value={a.progress} onChange={(e) => a.seek(+e.target.value)} />
);

const BARS = 36;
export function Voice({ m, time }: { m: VoiceMessage; time: ReactNode }) {
  const { avatars } = useEngine();
  const a = useAudio(m.src, m.duration);
  const wave = resample(m.waveform ?? seededWave(m.id, BARS), BARS);
  return (
    <div className={`wm-voice is-${m.from}`}>
      <span className="wm-avatar"><span>{m.avatar ? <img src={m.avatar} alt="" /> : avatars?.[m.from]}</span><i><Mic /></i></span>
      <button type="button" className="wm-toggle" aria-label={a.on ? "Pausar" : "Ouvir"} onClick={a.toggle} disabled={!m.src}>{a.on ? <Pause /> : <Play />}</button>
      <div className="wm-wave">
        <svg viewBox="0 0 154 22" preserveAspectRatio="none" aria-hidden>{wave.map((v, i) => { const h = 1.67 + v * 19.67; return <rect key={i} className={a.progress > i / BARS ? "is-done" : ""} x={i * 4.35} y={11 - h / 2} width="1.8" height={h} rx=".83" />; })}</svg>
        <b style={{ left: `${a.progress * 100}%` }} />
        <Seek a={a} />
      </div>
      <span className="wm-duration">{label(a, m.duration)}</span>
      <div className="wm-clock">{time}</div>
    </div>
  );
}
export function AudioFile({ m, time }: { m: AudioMessage; time: ReactNode }) {
  const a = useAudio(m.src, m.duration);
  return (
    <div className="wm-audio">
      <button type="button" className="wm-toggle" aria-label={a.on ? "Pausar" : "Ouvir"} onClick={a.toggle} disabled={!m.src}>{a.on ? <Pause /> : <Play />}</button>
      <div className="wm-track"><b style={{ left: `${a.progress * 100}%` }} /><Seek a={a} /></div>
      <span className="wm-duration">{label(a, m.duration)}</span>
      <span className="wm-note"><Note /></span>
      <span className="wm-transcribe">Transcrever</span>
      <div className="wm-clock">{time}</div>
    </div>
  );
}
