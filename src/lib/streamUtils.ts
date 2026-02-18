import { Platform } from "@/types/stream";

export function parseStreamUrl(url: string): { platform: Platform; channelId: string; isChannel?: boolean } | null {
  // YouTube - Vídeo específico
  const ytVideoMatch = url.match(/(?:youtube\.com\/(?:watch\?v=|live\/|embed\/)|youtu\.be\/)([a-zA-Z0-9_-]+)/);
  if (ytVideoMatch) return { platform: "youtube", channelId: ytVideoMatch[1], isChannel: false };
  
  // YouTube - Canal (@username, /c/nome, /channel/ID, /@handle)
  const ytChannelMatch = url.match(/youtube\.com\/(?:@|c\/|channel\/|user\/)([a-zA-Z0-9_-]+)/);
  if (ytChannelMatch) return { platform: "youtube", channelId: ytChannelMatch[1], isChannel: true };

  // Twitch - sempre é canal/username
  const twitchMatch = url.match(/(?:twitch\.tv\/)([a-zA-Z0-9_]+)/);
  if (twitchMatch) return { platform: "twitch", channelId: twitchMatch[1], isChannel: true };

  // Kick - sempre é canal/username
  const kickMatch = url.match(/(?:kick\.com\/)([a-zA-Z0-9_-]+)/);
  if (kickMatch) return { platform: "kick", channelId: kickMatch[1], isChannel: true };

  return null;
}

export function getEmbedUrl(platform: Platform, channelId: string, muted: boolean, volume: number = 100, isChannel: boolean = false): string {
  switch (platform) {
    case "youtube":
      if (isChannel) {
        // Para canais, tenta carregar a live stream ativa
        // Adiciona @ se não tiver (para handles)
        const channelIdentifier = channelId.startsWith('@') || channelId.startsWith('UC') ? channelId : `@${channelId}`;
        return `https://www.youtube.com/embed/live_stream?channel=${channelIdentifier}&autoplay=1&mute=${muted ? 1 : 0}&controls=0&modestbranding=1&rel=0&iv_load_policy=3&disablekb=1&enablejsapi=1&origin=${window.location.origin}`;
      }
      // Habilita API JS para controle via postMessage, desabilita controles nativos
      return `https://www.youtube.com/embed/${channelId}?autoplay=1&mute=${muted ? 1 : 0}&controls=0&modestbranding=1&rel=0&iv_load_policy=3&disablekb=1&enablejsapi=1&origin=${window.location.origin}`;
    case "twitch":
      // Twitch aceita volume de 0.0 a 1.0
      // Em desenvolvimento, usa localhost. Em produção, usa o hostname real
      const hostname = window.location.hostname;
      const parent = hostname === '127.0.0.1' || hostname === '' ? 'localhost' : hostname;
      const volumeValue = (volume / 100).toFixed(2);
      const mutedParam = muted ? 'true' : 'false';
      // Conforme documentação: https://dev.twitch.tv/docs/embed/video-and-clips/
      return `https://player.twitch.tv/?channel=${channelId}&parent=${parent}&muted=${mutedParam}&volume=${volumeValue}&autoplay=true`;
    case "kick":
      // Kick não suporta controle de volume via URL
      return `https://player.kick.com/${channelId}?muted=${muted}`;
  }
}

export function getChatUrl(platform: Platform, channelId: string): string | null {
  switch (platform) {
    case "youtube":
      return `https://www.youtube.com/live_chat?v=${channelId}&embed_domain=${window.location.hostname}`;
    case "twitch":
      const hostname = window.location.hostname;
      const parent = hostname === '127.0.0.1' || hostname === '' ? 'localhost' : hostname;
      return `https://www.twitch.tv/embed/${channelId}/chat?parent=${parent}&darkpopout`;
    case "kick":
      return `https://kick.com/${channelId}/chatroom`;
    default:
      return null;
  }
}

export function getPlatformLabel(platform: Platform): string {
  return platform.charAt(0).toUpperCase() + platform.slice(1);
}
