/** Ícones desenhados para este projeto. Nenhum arquivo do WhatsApp é usado. */
import type { SVGProps } from "react";
const S = ({ w, h, ...p }: SVGProps<SVGSVGElement> & { w: number; h: number }) => (
  <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" aria-hidden {...p} />
);
export const Reply = () => <S w={19} h={16} strokeWidth={1.2}><path d="M8.2.9.9 7.9l7.3 7V10.8c5 0 8 1.3 10 4.3-.4-6-4-9.8-10-9.9Z" /></S>;
export const Ticks = ({ single }: { single?: boolean }) => (
  <S w={15.4} h={10} strokeWidth={1.45}><path d={single ? "M4.5 6.5 7.2 9.2 14.6.8" : "M.8 6.3 3.6 9.2 10.2.8M6.6 8.3 7.5 9.2 14.6.8"} /></S>
);
export const Play = ({ size = 17 }: { size?: number }) => (
  <S w={size * 0.9} h={size} viewBox="0 0 15.3 17" fill="currentColor" strokeWidth={1.6}><path d="M.9.9v15.2L14.4 8.5Z" /></S>
);
export const Pause = ({ size = 17 }: { size?: number }) => (
  <S w={size * 0.9} h={size} viewBox="0 0 15.3 17" fill="currentColor" strokeWidth={1.4}><path d="M2 1h3v15H2zM10.3 1h3v15h-3z" /></S>
);
export const Mic = ({ scale = 1 }: { scale?: number }) => (
  <S w={12.6 * scale} h={21.3 * scale} viewBox="0 0 12.6 21.3" strokeWidth={1.3}><rect x="3.3" y=".3" width="6" height="12.4" rx="3" fill="currentColor" stroke="none" /><path d="M.7 8.8v1a5.6 5.6 0 0 0 11.2 0v-1M6.3 15.8v4.7" /></S>
);
export const Forward = () => <S w={16} h={14} strokeWidth={1.2} fill="currentColor"><path d="M9.2.9v3.6C4 4.7 1.2 7.7.8 12.7c2-2.8 4.6-3.7 8.4-3.7v3.7l6-5.9Z" /></S>;
export const Note = () => <S w={20} h={22} strokeWidth={1.8}><path d="M6.8 18V4.6L18 1.8V15M6.8 4.6 18 1.8v4.6L6.8 9.2Z" fill="none" /><path d="M6.8 4.6 18 1.8v3.8L6.8 8.4Z" fill="currentColor" /><ellipse cx="4.2" cy="18.1" rx="3.2" ry="2.8" fill="currentColor" stroke="none" /><ellipse cx="15.4" cy="15.2" rx="3.2" ry="2.8" fill="currentColor" stroke="none" /></S>;
export const Link = () => <S w={10} h={10} strokeWidth={1.1}><path d="M4.2 5.8a2 2 0 0 0 2.9 0l1.6-1.7a2 2 0 0 0-2.8-2.8l-.8.8M5.8 4.2a2 2 0 0 0-2.9 0L1.3 5.9a2 2 0 0 0 2.8 2.8l.8-.8" /></S>;
export const List = () => <svg width="18" height="14" viewBox="0 0 18 14" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden><path d="M6 2h11M6 7h11M6 12h11M1.5 2h.1M1.5 7h.1M1.5 12h.1" /></svg>;
export const Back = () => <S w={12} h={20} strokeWidth={2.6}><path d="M10.3 1.7 2 10l8.3 8.3" /></S>;
export const Plus = () => <S w={20} h={20} strokeWidth={2}><path d="M10 1v18M1 10h18" /></S>;
export const Camera = () => <S w={24} h={19} strokeWidth={1.7}><path d="M4 4h3l1.6-2.6h6.8L17 4h3a3 3 0 0 1 3 3v8a3 3 0 0 1-3 3H4a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3Z" /><circle cx="12" cy="10.7" r="4" /></S>;
export const Sticker = () => <S w={19} h={19} strokeWidth={1.5}><path d="M18 9V6.5A5.5 5.5 0 0 0 12.5 1h-6A5.5 5.5 0 0 0 1 6.5v6A5.5 5.5 0 0 0 6.5 18H9M18 9c-5 0-9 4-9 9M18 9c0 3-6 9-9 9" /></S>;
