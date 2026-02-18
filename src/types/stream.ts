export type Platform = "youtube" | "twitch" | "kick";

export interface Stream {
  id: string;
  platform: Platform;
  channelId: string;
  title: string;
  isMain: boolean;
  showChat: boolean;
  width: number; // percentage 25-100
  height: number; // pixels 300-1080
  volume: number; // 0-100
  isChannel?: boolean; // true se for um canal/usuário, false se for vídeo específico
}

export interface AppSettings {
  audioOnHover: boolean;
  gridColumns: number; // 0 = livre, 1-6 = número de colunas
}
