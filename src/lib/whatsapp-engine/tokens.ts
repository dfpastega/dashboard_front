/**
 * Medidas em pontos iOS (1 pt = 1 px CSS), extraídas de references/IMG_26xx.PNG.
 * Todo número visual mora aqui; componentes não têm medidas próprias do WhatsApp.
 */
export const iphone17pro = {
  name: "iPhone 17 Pro",
  screen: { width: 402, height: 874, radius: 55 },
  /** Faixas do sistema: barra de status em cima, indicador de início embaixo. */
  safe: { top: 62, bottom: 34 },
  /** Largura máxima do balão = tela − sideGap. */
  sideGap: 104,
  margin: 16.33,
  radius: 20.67,
  gapSameSender: 4.33,
  gapOtherSender: 13.33,
  gapDate: 14,
  gapTyping: 7,
  text: { size: 17, line: 22, tracking: -0.02, padLeft: 11.67, padRight: 12, padTop: 6.83, padBottom: 9.83, emojiLine: 20 },
  emoji: { scale: 1.24 },
  time: { size: 12, tracking: 0, right: 11.67, baseline: 7.33, gap: 12, ownRow: 13 },
  media: { maxHeight: 363.67 },
  button: { height: 42.33, size: 15, separator: 1, iconGap: 8.67, bodyExtra: 0.67 },
  card: { gap: 5, mediaHeight: 174.67, padTop: 4, padBottom: 4 },
  play: 51,
  voice: { height: 69.67 },
  audio: { height: 95.33 },
  typing: { width: 38.67, height: 30.67 },
};
export type Device = typeof iphone17pro;

/**
 * Outros aparelhos: mudam o tamanho da tela e as faixas do sistema. As medidas dos balões
 * são as do iPhone 17 Pro, supondo a mesma margem lateral; só ele foi conferido com prints.
 */
export function makeDevice(name: string, width: number, height: number, top: number, bottom: number, radius: number): Device {
  const card = iphone17pro.card, media = ((width - iphone17pro.sideGap) * card.mediaHeight) / (iphone17pro.screen.width - iphone17pro.sideGap);
  return { ...iphone17pro, name, screen: { width, height, radius }, safe: { top, bottom }, card: { ...card, mediaHeight: media } };
}
export const devices = {
  "iphone-17-pro": iphone17pro,
  "iphone-17-pro-max": makeDevice("iPhone 17 Pro Max", 440, 956, 62, 34, 55),
  "iphone-16": makeDevice("iPhone 15 e 16", 393, 852, 59, 34, 55),
  "iphone-16-plus": makeDevice("iPhone 15 e 16 Plus", 430, 932, 59, 34, 55),
  "iphone-14": makeDevice("iPhone 13, 14 e 16e", 390, 844, 47, 34, 47),
  "iphone-13-mini": makeDevice("iPhone 13 mini", 375, 812, 50, 34, 44),
  "iphone-se": makeDevice("iPhone SE", 375, 667, 20, 0, 0),
  "android-360": makeDevice("Android compacto", 360, 800, 36, 24, 28),
  "android-412": makeDevice("Android grande", 412, 915, 36, 24, 28),
} satisfies Record<string, Device>;
export type DeviceId = keyof typeof devices;

export interface Palette {
  /** Falso enquanto não houver print de referência para o tema. */
  calibrated: boolean;
  wallpaper: string; doodle: string; chrome: string; field: string; glass: string;
  bubbleIn: string; bubbleOut: string; insetIn: string; insetOut: string;
  text: string; mutedIn: string; mutedOut: string; action: string; disabled: string;
  separator: string; chip: string; waveOut: string; waveIn: string; knob: string;
  quote: string; read: string; link: string;
}
export const dark: Palette = {
  calibrated: true,
  wallpaper: "#0a0a0a", doodle: "#222222", chrome: "#111111", field: "#2b2b2b", glass: "rgba(60,62,62,.72)",
  bubbleIn: "#242626", bubbleOut: "#144d37", insetIn: "#1d1e1e", insetOut: "#103d2c",
  text: "#fafafa", mutedIn: "#a7a8a8", mutedOut: "#a1b8af", action: "#21c063", disabled: "#a7a8a8",
  separator: "#3a3b3b", chip: "#161717", waveOut: "#5b8273", waveIn: "#6a6c6c", knob: "#fafafa",
  quote: "#ffd279", read: "#53bdeb", link: "#21c063",
};
/** PROVISÓRIO: não há print do modo claro. Base: valores do talqui/template-builder (MIT) e estimativas. */
export const light: Palette = {
  calibrated: false,
  wallpaper: "#f5f2eb", doodle: "#e6e0d5", chrome: "#f7f7f7", field: "#ffffff", glass: "rgba(255,255,255,.8)",
  bubbleIn: "#ffffff", bubbleOut: "#d0fecf", insetIn: "#f5f5f5", insetOut: "#c3f0c2",
  text: "#0a0a0a", mutedIn: "#666666", mutedOut: "#5b7a5b", action: "#1b8748", disabled: "#8a8a8a",
  separator: "#e5e5e5", chip: "#ffffff", waveOut: "#9cc59b", waveIn: "#c4c4c4", knob: "#1b8748",
  quote: "#b7791f", read: "#1d9bf0", link: "#1b8748",
};
export const themes = { dark, light };
export type ThemeName = keyof typeof themes;
