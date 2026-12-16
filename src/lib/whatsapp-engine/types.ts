/** Modelo de conversa do motor. Um objeto por balão, do ponto de vista de quem segura o celular. */
export type Direction = "in" | "out";
export type Status = "sent" | "delivered" | "read";

interface Base {
  id: string;
  from: Direction;
  time: string;
  /** Só para mensagens enviadas. */
  status?: Status;
}

export interface MediaSource {
  src: string;
  /** Tamanho original. Define a proporção do balão. */
  width: number;
  height: number;
}
export interface VideoSource extends MediaSource {
  /** Só simulação: a Cloud API não documenta campo de thumbnail. Sem ele, usa o primeiro quadro. */
  poster?: string;
}
export interface LinkPreview { title: string; description?: string; host: string }
export interface Quote { author: string; text: string }
export interface Reply { id: string; title: string }

export interface TextMessage extends Base { type: "text"; text: string; linkPreview?: LinkPreview; quote?: Quote }
export interface ImageMessage extends Base { type: "image"; image: MediaSource; caption?: string }
export interface VideoMessage extends Base { type: "video"; video: VideoSource; caption?: string }
export interface VoiceMessage extends Base {
  type: "voice";
  src?: string;
  /** Segundos. */
  duration: number;
  /** Amplitudes de 0 a 1. Sem isso, uma onda estável é derivada do id. */
  waveform?: number[];
  avatar?: string;
}
/** Áudio enviado como arquivo (sem `voice: true`). */
export interface AudioMessage extends Base { type: "audio"; src?: string; duration: number }
export interface ButtonsMessage extends Base { type: "buttons"; header?: CardHeader; text: string; buttons: Reply[]; answered?: boolean }
/** Menu de opções: o balão tem um botão que abre a lista. Sem print de referência. */
export interface ListItem { id: string; title: string; description?: string }
export interface ListMessage extends Base { type: "list"; header?: string; text: string; button: string; items: ListItem[] }
export type CardHeader = ({ type: "image" } & MediaSource) | ({ type: "video" } & VideoSource);
export interface Card { header: CardHeader; text?: string; buttons: Reply[] }
export interface CarouselMessage extends Base { type: "carousel"; text: string; cards: Card[] }
export interface TypingMessage { id: string; type: "typing"; from: "in" }
export interface DateMarker { id: string; type: "date"; label: string }

export type Message =
  | TextMessage | ImageMessage | VideoMessage | VoiceMessage | AudioMessage
  | ButtonsMessage | ListMessage | CarouselMessage | TypingMessage | DateMarker;
