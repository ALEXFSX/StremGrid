import { Stream } from "@/types/stream";

// Dados mínimos para compartilhamento
interface ShareableStream {
  p: string; // platform
  c: string; // channelId
  t: string; // title
  m?: boolean; // isMain
  ch?: boolean; // showChat
  w?: number; // width
  h?: number; // height
  v?: number; // volume
  ic?: boolean; // isChannel
}

/**
 * Codifica as streams em uma string compacta para compartilhamento via URL
 */
export function encodeStreamsToUrl(streams: Stream[]): string {
  if (streams.length === 0) return '';
  
  const shareableStreams: ShareableStream[] = streams.map(stream => {
    const shareable: ShareableStream = {
      p: stream.platform,
      c: stream.channelId,
      t: stream.title,
    };
    
    // Só adiciona propriedades não-padrão para economizar espaço
    if (stream.isMain) shareable.m = true;
    if (stream.showChat) shareable.ch = true;
    if (stream.width !== 50) shareable.w = Math.round(stream.width * 100) / 100; // 2 decimais
    if (stream.height !== 400) shareable.h = stream.height;
    if (stream.volume !== 100) shareable.v = stream.volume;
    if (stream.isChannel) shareable.ic = true;
    
    return shareable;
  });
  
  // Converte para JSON e comprime com base64
  const json = JSON.stringify(shareableStreams);
  const compressed = btoa(encodeURIComponent(json));
  
  return compressed;
}

/**
 * Decodifica streams de uma URL compartilhada
 */
export function decodeStreamsFromUrl(encoded: string): Stream[] {
  if (!encoded) return [];
  
  try {
    // Decodifica de base64
    const json = decodeURIComponent(atob(encoded));
    const shareableStreams: ShareableStream[] = JSON.parse(json);
    
    // Converte de volta para formato completo
    const streams: Stream[] = shareableStreams.map((shareable, index) => ({
      id: `stream-${Date.now()}-${index}`,
      platform: shareable.p as any,
      channelId: shareable.c,
      title: shareable.t,
      isMain: shareable.m || false,
      showChat: shareable.ch || false,
      width: shareable.w ?? 50,
      height: shareable.h ?? 400,
      volume: shareable.v ?? 100,
      isChannel: shareable.ic || false,
    }));
    
    return streams;
  } catch (error) {
    console.error('Erro ao decodificar streams da URL:', error);
    return [];
  }
}

/**
 * Gera URL completa para compartilhamento
 */
export function generateShareUrl(streams: Stream[]): string {
  const encoded = encodeStreamsToUrl(streams);
  if (!encoded) return window.location.origin;
  
  const url = new URL(window.location.origin);
  url.hash = `streams=${encoded}`;
  
  return url.toString();
}

/**
 * Extrai streams da URL atual
 */
export function getStreamsFromCurrentUrl(): Stream[] | null {
  const hash = window.location.hash;
  if (!hash) return null;
  
  // Remove o # e extrai o parâmetro streams
  const params = hash.substring(1);
  const match = params.match(/streams=([^&]+)/);
  
  if (!match) return null;
  
  return decodeStreamsFromUrl(match[1]);
}
