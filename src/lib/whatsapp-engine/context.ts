import { createContext, useContext, type ReactNode } from "react";
import { iphone17pro, type Device } from "./tokens";
import type { CardHeader, Direction, ListMessage, Message, Reply } from "./types";
export interface Engine {
  device: Device;
  /** Foto de cada lado nas mensagens de voz. */
  avatars?: Partial<Record<Direction, ReactNode>>;
  onReply?: (message: Message, reply: Reply) => void;
  onList?: (message: ListMessage) => void;
  onOpen?: (media: CardHeader, caption?: string) => void;
}
export const EngineContext = createContext<Engine>({ device: iphone17pro });
export const useEngine = () => useContext(EngineContext);
