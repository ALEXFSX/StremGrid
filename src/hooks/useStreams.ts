import { useState, useCallback, useEffect } from "react";
import { Stream, Platform, AppSettings } from "@/types/stream";
import { toast } from "sonner";
import { getStreamsFromCurrentUrl } from "@/lib/shareUtils";

const STORAGE_KEY_STREAMS = "multistream-streams";
const STORAGE_KEY_SETTINGS = "multistream-settings";

// Polyfill para crypto.randomUUID
function generateUUID() {
  return (crypto.randomUUID ? crypto.randomUUID() : "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, function (c) {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  }));
}

// Carrega streams do localStorage ou da URL compartilhada
function loadStreams(): Stream[] {
  try {
    // Primeiro, verifica se há streams na URL (prioridade)
    const urlStreams = getStreamsFromCurrentUrl();
    if (urlStreams && urlStreams.length > 0) {
      console.log('Carregando streams da URL compartilhada:', urlStreams.length);
      // Limpa o hash da URL após carregar
      if (window.history.replaceState) {
        window.history.replaceState(null, '', window.location.pathname + window.location.search);
      }
      return urlStreams;
    }
    
    // Se não há streams na URL, carrega do localStorage
    const saved = localStorage.getItem(STORAGE_KEY_STREAMS);
    if (!saved) return [];
    
    const streams = JSON.parse(saved);
    // Migração: adiciona volume, height e isChannel para streams antigas que não têm essas propriedades
    return streams.map((stream: Stream) => ({
      ...stream,
      volume: stream.volume ?? 100,
      height: stream.height ?? 300,
      isChannel: stream.isChannel ?? false, // Por padrão assume vídeo específico
    }));
  } catch (error) {
    console.error("Erro ao carregar streams:", error);
    return [];
  }
}

// Carrega configurações do localStorage
function loadSettings(): AppSettings {
  try {
    const saved = localStorage.getItem(STORAGE_KEY_SETTINGS);
    const defaults: AppSettings = { audioOnHover: false, gridColumns: 0 };
    return saved ? { ...defaults, ...JSON.parse(saved) } : defaults;
  } catch (error) {
    console.error("Erro ao carregar configurações:", error);
    return { audioOnHover: false, gridColumns: 0 };
  }
}

// Distribui larguras equitativamente entre os streams
function distributeWidths(streams: Stream[]): Stream[] {
  if (streams.length === 0) return streams;
  
  const count = streams.length;
  
  // O gap-3 do Tailwind = 0.75rem
  // Calcula o gap real baseado no fontSize root
  const containerWidth = typeof window !== 'undefined' ? window.innerWidth : 1920;
  const rootFontSize = typeof window !== 'undefined' 
    ? parseFloat(getComputedStyle(document.documentElement).fontSize) 
    : 16;
  const gapPixels = 0.75 * rootFontSize; // 0.75rem
  const gapPercentage = (gapPixels / containerWidth) * 100;
  
  // Para N streams, temos (N-1) gaps
  const totalGapsPercentage = Math.max(0, count - 1) * gapPercentage;
  const availableWidth = 100 - totalGapsPercentage;
  
  // Calcula a largura base para cada stream
  // Subtrai 0.01% de margem de segurança para evitar wrap por arredondamento
  const baseWidth = Math.floor((availableWidth / count) * 100) / 100 - 0.01;
  
  return streams.map((stream) => ({
    ...stream,
    width: baseWidth,
  }));
}

export function useStreams() {
  const [streams, setStreams] = useState<Stream[]>(loadStreams);
  const [settings, setSettings] = useState<AppSettings>(loadSettings);

  // Salva streams no localStorage sempre que mudar
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_STREAMS, JSON.stringify(streams));
    } catch (error) {
      console.error("Erro ao salvar streams:", error);
    }
  }, [streams]);

  // Salva configurações no localStorage sempre que mudar
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_SETTINGS, JSON.stringify(settings));
    } catch (error) {
      console.error("Erro ao salvar configurações:", error);
    }
  }, [settings]);

  const addStream = useCallback((platform: Platform, channelId: string, title: string, isChannel?: boolean) => {
    setStreams((prev) => {
      // Calcula uma largura padrão baseada no número de streams
      const count = prev.length + 1;
      const containerWidth = typeof window !== 'undefined' ? window.innerWidth : 1920;
      const rootFontSize = typeof window !== 'undefined' 
        ? parseFloat(getComputedStyle(document.documentElement).fontSize) 
        : 16;
      const gapPixels = 0.75 * rootFontSize;
      const gapPercentage = (gapPixels / containerWidth) * 100;
      const totalGapsPercentage = Math.max(0, count - 1) * gapPercentage;
      const availableWidth = 100 - totalGapsPercentage;
      const defaultWidth = Math.floor((availableWidth / count) * 100) / 100 - 0.01;
      
      const newStream: Stream = {
        id: generateUUID(),
        platform,
        channelId,
        title,
        isMain: prev.length === 0,
        showChat: false,
        width: defaultWidth,
        height: 300,
        volume: 100,
        isChannel: isChannel,
      };
      
      return [...prev, newStream];
    });
  }, []);

  const removeStream = useCallback((id: string) => {
    setStreams((prev) => {
      const filtered = prev.filter((s) => s.id !== id);
      if (filtered.length > 0 && !filtered.some((s) => s.isMain)) {
        filtered[0].isMain = true;
      }
      // Mantém as larguras das streams restantes
      return filtered;
    });
  }, []);

  const setMainStream = useCallback((id: string) => {
    setStreams((prev) =>
      prev.map((s) => ({ ...s, isMain: s.id === id }))
    );
  }, []);

  const renameStream = useCallback((id: string, title: string) => {
    setStreams((prev) =>
      prev.map((s) => (s.id === id ? { ...s, title } : s))
    );
  }, []);

  const toggleChat = useCallback((id: string) => {
    setStreams((prev) =>
      prev.map((s) => (s.id === id ? { ...s, showChat: !s.showChat } : s))
    );
  }, []);

  const setStreamWidth = useCallback((id: string, width: number) => {
    setStreams((prev) =>
      prev.map((s) => (s.id === id ? { ...s, width: Math.min(100, Math.max(10, width)) } : s))
    );
  }, []);

  const setStreamHeight = useCallback((id: string, height: number) => {
    const clampedHeight = Math.min(1080, Math.max(200, height));
    setStreams((prev) =>
      prev.map((s) => (s.id === id ? { ...s, height: clampedHeight } : s))
    );
  }, []);

  const moveStream = useCallback((fromIndex: number, toIndex: number) => {
    setStreams((prev) => {
      const updated = [...prev];
      
      // Salva as larguras antes da troca
      const fromWidth = updated[fromIndex].width;
      const toWidth = updated[toIndex].width;
      
      // Troca as larguras ANTES de mover
      updated[fromIndex] = { ...updated[fromIndex], width: toWidth };
      updated[toIndex] = { ...updated[toIndex], width: fromWidth };
      
      // Agora move o stream da posição fromIndex para toIndex
      const [moved] = updated.splice(fromIndex, 1);
      updated.splice(toIndex, 0, moved);
      
      return updated;
    });
  }, []);

  const setStreamVolume = useCallback((id: string, volume: number) => {
    setStreams((prev) =>
      prev.map((s) => (s.id === id ? { ...s, volume: Math.min(100, Math.max(0, volume)) } : s))
    );
  }, []);

  // Atualiza campos arbitrários de uma stream existente
  const updateStream = useCallback((id: string, patch: Partial<Stream>) => {
    setStreams((prev) => prev.map((s) => (s.id === id ? { ...s, ...patch } : s)));
  }, []);

  const toggleAudioOnHover = useCallback(() => {
    setSettings((prev) => {
      const newAudioOnHover = !prev.audioOnHover;
      
      // Se está ativando audioOnHover e há streams da Kick, mostra aviso
      if (newAudioOnHover) {
        const hasKickStreams = streams.some(s => s.platform === 'kick');
        if (hasKickStreams) {
          toast.info('Kick: Controle de Áudio Limitado', {
            description: 'Streams da Kick só suportam mute/unmute no modo Audio on Hover. YouTube e Twitch tem controle fino de volume.',
            duration: 10000,
          });
        }
      }
      
      return { ...prev, audioOnHover: newAudioOnHover };
    });
  }, [streams]);

  const setGridColumns = useCallback((columns: number) => {
    setSettings((prev) => ({ ...prev, gridColumns: columns }));
  }, []);

  const redistributeWidths = useCallback(() => {
    setStreams((prev) => distributeWidths(prev));
  }, []);

  return {
    streams,
    settings,
    addStream,
    removeStream,
    setMainStream,
    renameStream,
    toggleChat,
    setStreamWidth,
    setStreamHeight,
    setStreamVolume,
    moveStream,
    toggleAudioOnHover,
    setGridColumns,
    redistributeWidths,
    updateStream,
  };
}
