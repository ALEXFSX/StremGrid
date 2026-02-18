import { useState, useCallback, useRef, useEffect, memo } from "react";
import { Stream } from "@/types/stream";
import { getEmbedUrl, getChatUrl, getPlatformLabel, parseStreamUrl } from "@/lib/streamUtils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Slider } from "@/components/ui/slider";
import {
  Volume2,
  VolumeX,
  MessageSquare,
  X,
  Star,
  GripVertical,
  Pencil,
  Check,
  Volume1,
  Play,
  Pause,
  SkipForward,
  SkipBack,
  Radio,
  AlertTriangle,
} from "lucide-react";
import { cn } from "@/lib/utils";

// Declaração de tipo para Twitch Embed API
declare global {
  interface Window {
    Twitch?: {
      Embed: new (elementId: string, options: any) => any;
      Player?: any;
    };
  }
}

interface StreamPanelProps {
  stream: Stream;
  index: number;
  totalStreams: number;
  audioOnHover: boolean;
  gridColumns: number;
  hoveredStreamId: string | null;
  onHoverChange: (id: string | null) => void;
  onRemove: (id: string) => void;
  onSetMain: (id: string) => void;
  onToggleChat: (id: string) => void;
  onSetWidth: (id: string, width: number) => void;
  onSetHeight: (id: string, height: number) => void;
  onSetVolume: (id: string, volume: number) => void;
  onMove: (from: number, to: number) => void;
  onRename: (id: string, title: string) => void;
  onDragStart: (index: number) => void;
  onDragOver: (e: React.DragEvent, index: number) => void;
  onDragEnd: () => void;
  isDragOver: boolean;
  onUpdate: (id: string, patch: Partial<Stream>) => void;
}

export const StreamPanel = memo(function StreamPanel({
  stream,
  index,
  totalStreams,
  audioOnHover,
  gridColumns,
  hoveredStreamId,
  onHoverChange,
  onRemove,
  onSetMain,
  onToggleChat,
  onSetWidth,
  onSetHeight,
  onSetVolume,
  onMove,
  onRename,
  onUpdate,
  onDragStart,
  onDragOver,
  onDragEnd,
  isDragOver,
}: StreamPanelProps) {
  const [isHovering, setIsHovering] = useState(false);
  const [showControls, setShowControls] = useState(false);
  const [isResizing, setIsResizing] = useState(false);
  const [resizeWidth, setResizeWidth] = useState<number | null>(null);
  const [isResizingHeight, setIsResizingHeight] = useState(false);
  const [resizeHeight, setResizeHeight] = useState<number | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [editTitle, setEditTitle] = useState(stream.title);
  // URL editing state
  const [isEditingUrl, setIsEditingUrl] = useState(false);
  const [editUrl, setEditUrl] = useState("");
  const [urlError, setUrlError] = useState<string | null>(null);
  const [localVolume, setLocalVolume] = useState(stream.volume);
  const [isPlaying, setIsPlaying] = useState(true);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [isLive, setIsLive] = useState(false);
  const [isBehindLive, setIsBehindLive] = useState(false);
  const [playerReady, setPlayerReady] = useState(false);
  const [twitchPlayerReady, setTwitchPlayerReady] = useState(false);
  const [isSeeking, setIsSeeking] = useState(false);
  const [willWrap, setWillWrap] = useState(false);
  const [animatedDisplayVolume, setAnimatedDisplayVolume] = useState(stream.volume);
  const [containerWidth, setContainerWidth] = useState<number>(999); // Inicializa com valor alto para mostrar controles até calcular
  const containerRef = useRef<HTMLDivElement>(null);
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const twitchEmbedRef = useRef<HTMLDivElement>(null);
  const twitchPlayerRef = useRef<any>(null);
  const hoverTimeoutRef = useRef<NodeJS.Timeout>();
  const volumeTimeoutRef = useRef<NodeJS.Timeout>();
  const lastDurationRef = useRef<number>(0);
  const durationIncreaseCountRef = useRef<number>(0);
  const lastHapticRef = useRef<number>(0);
  const hideControlsTimeoutRef = useRef<NodeJS.Timeout>();
  const leaveDelayTimeoutRef = useRef<NodeJS.Timeout>();
  const volumeAnimationRef = useRef<number>();

  // Sync local volume with stream volume
  useEffect(() => {
    setLocalVolume(stream.volume);
  }, [stream.volume]);

  // Reset live detection quando mudar de stream
  useEffect(() => {
    setIsLive(false);
    setIsBehindLive(false);
    setDuration(0);
    setCurrentTime(0);
    lastDurationRef.current = 0;
    durationIncreaseCountRef.current = 0;
    
    // Se for um canal do YouTube (isChannel), assume que é live por padrão
    // A URL nesse caso usa /live_stream que sempre aponta para live ativa
    if (stream.platform === 'youtube' && stream.isChannel) {
      setIsLive(true);
    }
  }, [stream.id, stream.channelId, stream.platform, stream.isChannel]);

  // Fecha chat automaticamente se for YouTube e não for live
  useEffect(() => {
    if (stream.platform === 'youtube' && !isLive && stream.showChat) {
      onToggleChat(stream.id);
    }
  }, [isLive, stream.platform, stream.showChat, stream.id, onToggleChat]);

  // Handle volume change with debounce
  const handleVolumeChange = (value: number) => {
    setLocalVolume(value);
    
    // Para YouTube, enviar comando imediatamente ao player
    if (stream.platform === 'youtube' && iframeRef.current) {
      sendPlayerCommand('setVolume', [value]);
      // Se o volume for 0, muta o player
      if (value === 0) {
        sendPlayerCommand('mute');
      } else if (localVolume === 0 && value > 0) {
        // Se estava em 0 e agora é maior que 0, desmuta
        sendPlayerCommand('unMute');
      }
    }
    
    // Para outras plataformas, atualiza com debounce (evita reloads constantes)
    if (volumeTimeoutRef.current) {
      clearTimeout(volumeTimeoutRef.current);
    }
    
    volumeTimeoutRef.current = setTimeout(() => {
      onSetVolume(stream.id, value);
    }, stream.platform === 'youtube' ? 100 : 1500); // Twitch/Kick: 1.5s debounce
  };

  // Toggle mute/unmute
  const toggleMute = () => {
    if (audioOnHover && (stream.platform === 'youtube' || stream.platform === 'kick' || stream.platform === 'twitch')) {
      // No modo audioOnHover, não permite alteração manual
      return;
    }
    
    if (localVolume === 0) {
      // Se está mutado, restaura para 100%
      handleVolumeChange(100);
    } else {
      // Se tem volume, muta (vai para 0)
      handleVolumeChange(0);
    }
  };

  // Calcula o volume efetivo baseado no modo audioOnHover e hover state
  const calculateEffectiveVolume = useCallback(() => {
    // Se não está em modo audioOnHover, usa volume normal
    if (!audioOnHover) {
      return localVolume;
    }

    // YouTube e Twitch: controle fino de volume
    if (stream.platform === 'youtube' || stream.platform === 'twitch') {
      // Se é a stream principal
      if (stream.isMain) {
        // Se há alguma stream secundária com hover, baixa para 30%
        if (hoveredStreamId && hoveredStreamId !== stream.id) {
          return 20;
        }
        // Caso contrário, usa volume configurado
        return localVolume;
      }

      // Se é stream secundária
      // Se está com hover, aumenta para 70%
      if (hoveredStreamId === stream.id) {
        return 80;
      }
      
      // Caso contrário, fica em 0
      return 0;
    }

    // Kick: apenas mute/unmute (sem controle fino de volume)
    if (stream.platform === 'kick') {
      // Se é a stream principal
      if (stream.isMain) {
        // Se há alguma stream secundária com hover, muta
        if (hoveredStreamId && hoveredStreamId !== stream.id) {
          return 0;
        }
        // Caso contrário, desmuta
        return 100;
      }

      // Se é stream secundária
      // Se está com hover, desmuta
      if (hoveredStreamId === stream.id) {
        return 100;
      }
      
      // Caso contrário, fica mutado
      return 0;
    }
    
    return localVolume;
  }, [stream.platform, stream.isMain, stream.id, audioOnHover, hoveredStreamId, localVolume]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (volumeTimeoutRef.current) {
        clearTimeout(volumeTimeoutRef.current);
      }
      if (hideControlsTimeoutRef.current) {
        clearTimeout(hideControlsTimeoutRef.current);
      }
      if (leaveDelayTimeoutRef.current) {
        clearTimeout(leaveDelayTimeoutRef.current);
      }
      // Cleanup Twitch player
      if (twitchPlayerRef.current) {
        twitchPlayerRef.current = null;
      }
    };
  }, []);

  // Monitora a largura do container baseado na porcentagem
  useEffect(() => {
    const updateWidth = () => {
      // Calcula largura real em pixels baseado na porcentagem do stream
      const viewportWidth = window.innerWidth;
      const calculatedWidth = (viewportWidth * stream.width) / 100;
      setContainerWidth(calculatedWidth);
    };

    // Atualiza largura inicial
    updateWidth();

    // Atualiza na mudança de tamanho da janela
    window.addEventListener('resize', updateWidth);

    return () => {
      window.removeEventListener('resize', updateWidth);
    };
  }, [stream.width, stream.title]);

  // Inicializa Twitch Embed quando plataforma for Twitch
  useEffect(() => {
    if (stream.platform !== 'twitch' || !twitchEmbedRef.current) return;
    
    // Reset do estado quando mudar de canal
    setTwitchPlayerReady(false);
    
    // Verifica se o Twitch SDK está disponível
    if (typeof window.Twitch === 'undefined' || !window.Twitch.Embed) {
      console.error('Twitch Embed SDK não carregado');
      return;
    }

    const hostname = window.location.hostname;
    const parent = hostname === '127.0.0.1' || hostname === '' ? 'localhost' : hostname;

    // Cria o Twitch Embed (usa ID do elemento, não o elemento em si)
    const embed = new window.Twitch.Embed(`twitch-embed-${stream.id}`, {
      width: '100%',
      height: '100%',
      channel: stream.channelId,
      layout: 'video',
      autoplay: true,
      muted: true, // Sempre inicia muted para permitir autoplay (o useEffect de volume ajusta depois)
      parent: [parent]
    });

    // Armazena referência ao player
    embed.addEventListener('ready', () => {
      const player = embed.getPlayer();
      twitchPlayerRef.current = player;
      
      // Marca player como pronto, o que vai triggerar o useEffect de volume
      setTwitchPlayerReady(true);
    });

    return () => {
      // Cleanup do embed
      if (twitchEmbedRef.current) {
        twitchEmbedRef.current.innerHTML = '';
      }
      twitchPlayerRef.current = null;
      setTwitchPlayerReady(false);
    };
  }, [stream.platform, stream.channelId, stream.id]);

  // Atualiza volume do Twitch player quando mudado
  useEffect(() => {
    if (stream.platform !== 'twitch') return;
    
    if (!twitchPlayerReady || !twitchPlayerRef.current) return;
    
    const player = twitchPlayerRef.current;
    const effectiveVolume = calculateEffectiveVolume();
    
    // Aplica volume
    if (effectiveVolume === 0) {
      player.setMuted(true);
    } else {
      player.setMuted(false);
      player.setVolume(effectiveVolume / 100);
    }
  }, [stream.platform, stream.channelId, twitchPlayerReady, stream.volume, audioOnHover, stream.isMain, hoveredStreamId, localVolume]);

  // Auto-hide controls after 15 seconds of inactivity (apenas para YouTube)
  const resetHideTimer = useCallback(() => {
    // Só ativa timer para YouTube
    if (stream.platform !== 'youtube') return;
    
    if (hideControlsTimeoutRef.current) {
      clearTimeout(hideControlsTimeoutRef.current);
    }
    
    if (showControls && isHovering) {
      hideControlsTimeoutRef.current = setTimeout(() => {
        setShowControls(false);
      }, 15000); // 15 segundos
    }
  }, [showControls, isHovering, stream.platform]);

  // Reset timer when controls are shown or mouse moves
  useEffect(() => {
    if (showControls && isHovering) {
      resetHideTimer();
    }
  }, [showControls, isHovering, resetHideTimer]);

  // Controle do player via postMessage (YouTube API)
  const sendPlayerCommand = useCallback((command: string, args?: any) => {
    if (!iframeRef.current || stream.platform !== 'youtube') return;
    
    const message = {
      event: 'command',
      func: command,
      args: args || []
    };
    
    iframeRef.current.contentWindow?.postMessage(JSON.stringify(message), '*');
  }, [stream.platform]);

  const togglePlayPause = useCallback(() => {
    if (stream.platform === 'youtube') {
      if (isPlaying) {
        sendPlayerCommand('pauseVideo');
      } else {
        sendPlayerCommand('playVideo');
      }
      setIsPlaying(!isPlaying);
    }
  }, [isPlaying, sendPlayerCommand, stream.platform]);

  const handleSeek = useCallback((value: number) => {
    if (stream.platform === 'youtube' && duration > 0) {
      const seekTime = (value / 100) * duration;
      setIsSeeking(true);
      setCurrentTime(seekTime); // Atualiza localmente para feedback imediato
      sendPlayerCommand('seekTo', [seekTime, true]);
      
      // Para de bloquear atualizações após um delay
      setTimeout(() => {
        setIsSeeking(false);
      }, 500);
    }
  }, [duration, sendPlayerCommand, stream.platform]);

  const handleSeekStart = useCallback(() => {
    setIsSeeking(true);
  }, []);

  const handleSeekEnd = useCallback(() => {
    setTimeout(() => {
      setIsSeeking(false);
    }, 300);
  }, []);

  const skipForward = useCallback(() => {
    if (stream.platform === 'youtube' && iframeRef.current && duration > 0) {
      const newTime = Math.min(currentTime + 10, duration);
      const message = {
        event: 'command',
        func: 'seekTo',
        args: [newTime, true]
      };
      iframeRef.current.contentWindow?.postMessage(JSON.stringify(message), '*');
      
      // Solicita atualização imediata do tempo
      setTimeout(() => {
        if (iframeRef.current) {
          const timeMessage = {
            event: 'command',
            func: 'getCurrentTime',
            args: []
          };
          iframeRef.current.contentWindow?.postMessage(JSON.stringify(timeMessage), '*');
        }
      }, 100);
    }
  }, [currentTime, duration, stream.platform]);

  const skipBackward = useCallback(() => {
    if (stream.platform === 'youtube' && iframeRef.current) {
      const newTime = Math.max(currentTime - 10, 0);
      const message = {
        event: 'command',
        func: 'seekTo',
        args: [newTime, true]
      };
      iframeRef.current.contentWindow?.postMessage(JSON.stringify(message), '*');
      
      // Solicita atualização imediata do tempo
      setTimeout(() => {
        if (iframeRef.current) {
          const timeMessage = {
            event: 'command',
            func: 'getCurrentTime',
            args: []
          };
          iframeRef.current.contentWindow?.postMessage(JSON.stringify(timeMessage), '*');
        }
      }, 100);
    }
  }, [currentTime, stream.platform]);

  const goToLive = useCallback(() => {
    if (stream.platform === 'youtube' && isLive) {
      sendPlayerCommand('seekTo', [duration, true]);
      setCurrentTime(duration);
      setIsBehindLive(false);
    }
  }, [duration, isLive, sendPlayerCommand, stream.platform]);

  // Listener para mensagens do player
  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (event.origin !== 'https://www.youtube.com') return;
      
      try {
        const data = typeof event.data === 'string' ? JSON.parse(event.data) : event.data;
        
        // Player está pronto
        if (data.event === 'onReady') {
          setPlayerReady(true);
          // O volume inicial será aplicado pelo useEffect que calcula effectiveVolume
        }
        
        if (data.event === 'onStateChange') {
          // 1 = playing, 2 = paused
          setIsPlaying(data.info === 1);
        }
        
        if (data.event === 'infoDelivery' && data.info) {
          // Só atualiza currentTime se não estiver fazendo seek e se o valor for maior ou igual ao atual
          if (data.info.currentTime !== undefined && !isSeeking && data.info.currentTime >= currentTime) {
            setCurrentTime(data.info.currentTime);
          }
          if (data.info.duration !== undefined) {
            const newDuration = data.info.duration;
            setDuration(newDuration);
            
            // Detecta se é uma transmissão ao vivo
            // Lives do YouTube têm duração que aumenta continuamente
            if (newDuration > lastDurationRef.current && newDuration > 0) {
              // Incrementa contador de aumentos consecutivos
              durationIncreaseCountRef.current += 1;
              
              // Detecção mais agressiva de live:
              // 1. Se a duração aumentou pelo menos 2 vezes (mais rápido que antes)
              // 2. OU se a diferença entre currentTime e duration é pequena (indica live)
              // 3. OU se a duração é muito alta (>= 12h pode indicar live longa ou VOD de live)
              const timeDiff = newDuration - (data.info.currentTime || 0);
              const isProbablyLive = durationIncreaseCountRef.current >= 2 || 
                                      (timeDiff > 0 && timeDiff < 30 && newDuration > 60) ||
                                      newDuration >= 43200; // 12 horas
              
              if (isProbablyLive) {
                setIsLive(true);
              }
            } else if (newDuration === lastDurationRef.current && newDuration > 0) {
              // Duração parou de crescer
              // Só marca como não-live se teve poucas aumentos E não é uma duração muito alta
              if (durationIncreaseCountRef.current < 2 && newDuration < 43200) {
                setIsLive(false);
              }
            }
            
            lastDurationRef.current = newDuration;
          }
          
          // Verifica se está atrasado em relação ao live (mais de 5 segundos)
          if (data.info.currentTime !== undefined && data.info.duration !== undefined) {
            const timeDiff = data.info.duration - data.info.currentTime;
            setIsBehindLive(timeDiff > 5);
          }
          
          // Atualiza progresso de vídeo
          if (data.info.videoLoadedFraction !== undefined) {
            // Vídeo está carregando
          }
        }
        
        // Resposta de getVideoData para detectar live
        if (typeof data === 'object' && data.method === 'getVideoData' && data.value) {
          // YouTube retorna isLive no videoData quando disponível
          if (data.value.isLive !== undefined) {
            setIsLive(data.value.isLive);
          }
        }
        
        // Resposta direta de getCurrentTime - só atualiza se não estiver fazendo seek e se o valor for maior ou igual ao atual
        if (typeof data === 'object' && data.method === 'getCurrentTime' && !isSeeking && (data.value || 0) >= currentTime) {
          setCurrentTime(data.value || 0);
        }
        
        // Resposta direta de getDuration  
        if (typeof data === 'object' && data.method === 'getDuration') {
          setDuration(data.value || 0);
        }
      } catch (e) {
        // Ignora mensagens que não são JSON válido
      }
    };

    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [isSeeking, currentTime]);

  // Solicita informações do player periodicamente
  useEffect(() => {
    if (stream.platform !== 'youtube' || !iframeRef.current) return;
    
    // Inicializa o listener quando o iframe carregar
    const initPlayer = () => {
      if (iframeRef.current) {
        const listenMessage = {
          event: 'listening',
          id: stream.id,
          channel: 'widget'
        };
        iframeRef.current.contentWindow?.postMessage(JSON.stringify(listenMessage), '*');
      }
    };
    
    // Tenta inicializar após um pequeno delay
    setTimeout(initPlayer, 1000);
    
    // Polling mais frequente para atualizar o tempo
    const interval = setInterval(() => {
      if (iframeRef.current && playerReady) {
        const timeMessage = {
          event: 'listening',
          id: stream.id,
          channel: 'widget'
        };
        iframeRef.current.contentWindow?.postMessage(JSON.stringify(timeMessage), '*');
        
        const message = {
          event: 'command',
          func: 'getCurrentTime',
          args: []
        };
        iframeRef.current.contentWindow?.postMessage(JSON.stringify(message), '*');
        
        const durationMessage = {
          event: 'command',
          func: 'getDuration',
          args: []
        };
        iframeRef.current.contentWindow?.postMessage(JSON.stringify(durationMessage), '*');
        
        // Requisita videoData para detectar live de forma mais precisa
        const videoDataMessage = {
          event: 'command',
          func: 'getVideoData',
          args: []
        };
        iframeRef.current.contentWindow?.postMessage(JSON.stringify(videoDataMessage), '*');
      }
    }, 500); // Atualiza a cada 500ms para resposta mais rápida

    return () => clearInterval(interval);
  }, [stream.platform, stream.id, playerReady]);

  // Atalhos de teclado para setas
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Ignora se o usuário estiver digitando em um input ou textarea
      const target = e.target as HTMLElement;
      if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA') {
        return;
      }
      
      // Só processa se o mouse estiver sobre este player
      if (!isHovering) return;
      
      // Player controls (apenas para YouTube)
      if (stream.platform === 'youtube') {
        if (e.key === 'ArrowLeft') {
          e.preventDefault();
          skipBackward();
        } else if (e.key === 'ArrowRight') {
          e.preventDefault();
          skipForward();
        } else if (e.code === 'Space' || e.key === ' ') {
          e.preventDefault();
          e.stopPropagation();
          togglePlayPause();
        }
      }
      
      // Stream controls (funciona para todas as plataformas)
      if (e.key === 'm' || e.key === 'M') {
        e.preventDefault();
        toggleMute();
      } else if (e.key === 'c' || e.key === 'C') {
        e.preventDefault();
        onToggleChat(stream.id);
      } else if (e.key === 's' || e.key === 'S') {
        e.preventDefault();
        onSetMain(stream.id);
      } else if (e.key === '+' || e.key === '=') {
        e.preventDefault();
        const newVolume = Math.min(100, localVolume + 10);
        handleVolumeChange(newVolume);
      } else if (e.key === '-' || e.key === '_') {
        e.preventDefault();
        const newVolume = Math.max(0, localVolume - 10);
        handleVolumeChange(newVolume);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isHovering, skipBackward, skipForward, togglePlayPause, toggleMute, stream.platform, stream.id, onToggleChat, onSetMain, localVolume, handleVolumeChange]);

  // Aplica o volume ao player (diferentes métodos por plataforma)
  useEffect(() => {
    if (!iframeRef.current) return;
    
    const effectiveVolume = calculateEffectiveVolume();
    
    // YouTube: usa API (não recarrega)
    if (stream.platform === 'youtube' && playerReady) {
      sendPlayerCommand('setVolume', [effectiveVolume]);
      
      if (effectiveVolume === 0) {
        sendPlayerCommand('mute');
      } else {
        sendPlayerCommand('unMute');
      }
      return;
    }
    
    // Para Twitch e Kick: recarrega iframe quando necessário
    if (stream.platform === 'twitch' || stream.platform === 'kick') {
      const currentSrc = iframeRef.current.src;
      
      try {
        const url = new URL(currentSrc);
        
        if (stream.platform === 'twitch') {
          // Twitch suporta parâmetro de volume
          const newVolume = (stream.volume / 100).toFixed(2);
          const currentVolume = url.searchParams.get('volume');
          const currentMuted = url.searchParams.get('muted');
          const newMuted = stream.volume === 0 ? 'true' : 'false';
          
          // Só recarrega se os valores salvos mudaram
          if (currentVolume !== newVolume || currentMuted !== newMuted) {
            url.searchParams.set('volume', newVolume);
            url.searchParams.set('muted', newMuted);
            iframeRef.current.src = url.toString();
          }
        } else {
          // Kick: suporta apenas mute
          // No modo audioOnHover, usa effectiveVolume; caso contrário, usa stream.volume
          const shouldMute = audioOnHover ? effectiveVolume === 0 : stream.volume === 0;
          const currentMuted = url.searchParams.get('muted');
          const newMuted = shouldMute ? 'true' : 'false';
          
          // Recarrega se mute mudou (tanto por hover quanto por alteração manual)
          if (currentMuted !== newMuted) {
            url.searchParams.set('muted', newMuted);
            iframeRef.current.src = url.toString();
          }
        }
      } catch (e) {
        console.error('Error updating iframe URL:', e);
      }
    }
  }, [stream.platform, stream.volume, playerReady, audioOnHover, stream.isMain, hoveredStreamId, calculateEffectiveVolume, sendPlayerCommand]);

  // Calcula o volume efetivo aplicado ao player
  const effectiveVolume = calculateEffectiveVolume();

  // Calcula o volume que deve ser exibido no UI
  const displayVolume = (audioOnHover && (stream.platform === 'youtube' || stream.platform === 'twitch')) ? effectiveVolume : localVolume;

  // Anima o volume do display de forma progressiva
  useEffect(() => {
    // Cancela animação anterior se existir
    if (volumeAnimationRef.current) {
      cancelAnimationFrame(volumeAnimationRef.current);
    }

    const targetVolume = displayVolume;
    const duration = 300; // ms para completar a animação
    const startVolume = animatedDisplayVolume;
    const startTime = Date.now();

    const animate = () => {
      const elapsed = Date.now() - startTime;
      const progress = Math.min(elapsed / duration, 1);
      
      // Easing function (ease-out)
      const eased = 1 - Math.pow(1 - progress, 3);
      
      const currentVolume = startVolume + (targetVolume - startVolume) * eased;
      setAnimatedDisplayVolume(currentVolume);

      if (progress < 1) {
        volumeAnimationRef.current = requestAnimationFrame(animate);
      } else {
        setAnimatedDisplayVolume(targetVolume);
        volumeAnimationRef.current = undefined;
      }
    };

    volumeAnimationRef.current = requestAnimationFrame(animate);

    return () => {
      if (volumeAnimationRef.current) {
        cancelAnimationFrame(volumeAnimationRef.current);
        volumeAnimationRef.current = undefined;
      }
    };
  }, [displayVolume]);

  // Build embed URL - Para YouTube, não inclui volume/mute (usa API)
  // Para Twitch/Kick, sempre inicia mutado para permitir autoplay
  const embedUrl = getEmbedUrl(
    stream.platform, 
    stream.channelId, 
    stream.platform === 'youtube' ? false : true, // YouTube: sempre desmutado (API controla), outros: sempre mutado no início
    stream.platform === 'youtube' ? 100 : localVolume, // YouTube usa API, Twitch/Kick usa URL
    stream.isChannel // Passa se é um canal ou vídeo específico
  );
  const chatUrl = getChatUrl(stream.platform, stream.channelId);

  const platformColorClass =
    stream.platform === "youtube"
      ? "text-youtube"
      : stream.platform === "twitch"
      ? "text-twitch"
      : "text-kick";

  const handleResizeStart = useCallback(
    (e: React.MouseEvent) => {
      // Só permitir resize com botão esquerdo do mouse
      if (e.button !== 0) return;
      
      e.preventDefault();
      e.stopPropagation();
      setIsResizing(true);
      setResizeWidth(stream.width);
      const parentEl = containerRef.current?.parentElement;
      if (!parentEl) return;
      const parentWidth = parentEl.clientWidth;
      const startX = e.clientX;
      const startWidth = stream.width;

      // Função para fornecer feedback háptico
      const triggerHaptic = () => {
        const now = Date.now();
        // Evita múltiplas vibrações em menos de 200ms
        if (now - lastHapticRef.current < 200) return;
        lastHapticRef.current = now;
        
        // Tenta usar a API de vibração (funciona em alguns browsers mobile e Mac com touchpad)
        if ('vibrate' in navigator) {
          navigator.vibrate(50);
        }
        
        // Para Macs com touchpad, podemos tentar usar o feedback através de um pequeno "bump" visual
        // que simula resistência
      };

      // Calcula a largura total ocupada na linha atual antes deste stream
      const calculateCurrentLineWidth = () => {
        if (!containerRef.current?.parentElement) return 0;
        
        const siblings = Array.from(containerRef.current.parentElement.children) as HTMLElement[];
        let lineWidth = 0;
        let currentY = containerRef.current.offsetTop;
        let elementCount = 0;
        
        for (const sibling of siblings) {
          if (sibling === containerRef.current) break;
          if (sibling.offsetTop === currentY) {
            // Mesmo na mesma linha
            const siblingWidth = parseFloat(getComputedStyle(sibling).width);
            lineWidth += (siblingWidth / parentWidth) * 100;
            elementCount++;
          } else if (sibling.offsetTop > currentY) {
            // Próxima linha, para de contar
            break;
          }
        }
        
        // Adiciona os gaps entre os elementos na linha (elementCount gaps até agora)
        if (elementCount > 0) {
          const rootFontSize = parseFloat(getComputedStyle(document.documentElement).fontSize);
          const gapPixels = 0.75 * rootFontSize; // 0.75rem (gap-3)
          const gapPercentage = (gapPixels / parentWidth) * 100;
          lineWidth += elementCount * gapPercentage; // elementCount gaps (incluindo o gap antes deste elemento)
        }
        
        return lineWidth;
      };

      const onMouseMove = (ev: MouseEvent) => {
        // Verificar se o botão esquerdo ainda está pressionado
        if (ev.buttons !== 1) {
          onMouseUp();
          return;
        }
        
        const delta = ev.clientX - startX;
        let newWidth = Math.round(startWidth + (delta / parentWidth) * 100);
        
        // Se grid está ativo, fazer snap às colunas do grid
        if (gridColumns > 0) {
          // Calcula o gap em porcentagem baseado na largura do container
          // gap-3 do Tailwind = 0.75rem
          const rootFontSize = parseFloat(getComputedStyle(document.documentElement).fontSize);
          const gapPixels = 0.75 * rootFontSize; // 0.75rem
          const gapPercentage = (gapPixels / parentWidth) * 100;
          
          // Total de gaps na linha (entre as colunas)
          const totalGapsPercentage = Math.max(0, gridColumns - 1) * gapPercentage;
          
          // Espaço disponível para os players
          const availableWidth = 100 - totalGapsPercentage;
          
          // Largura de cada coluna
          const columnWidth = availableWidth / gridColumns;
          
          // Encontra quantas colunas o player deveria ocupar
          const columns = Math.max(1, Math.min(gridColumns, Math.round(newWidth / columnWidth)));
          
          // Calcula a largura final:
          // N colunas * largura da coluna + (N-1) gaps internos
          // Arredonda com 2 casas decimais e subtrai margem de segurança para evitar wrap
          newWidth = Math.floor((columnWidth * columns + gapPercentage * (columns - 1)) * 100) / 100 - 0.01;
        }
        
        setResizeWidth(newWidth);
        onSetWidth(stream.id, newWidth);
        
        // Verifica se vai quebrar linha
        const currentLineWidth = calculateCurrentLineWidth();
        const totalWidth = currentLineWidth + newWidth;
        const WRAP_THRESHOLD = 98; // 98% para dar margem ao gap
        
        if (totalWidth > WRAP_THRESHOLD && !willWrap) {
          setWillWrap(true);
          triggerHaptic();
        } else if (totalWidth <= WRAP_THRESHOLD && willWrap) {
          setWillWrap(false);
        }
      };
      
      const onMouseUp = () => {
        setIsResizing(false);
        setResizeWidth(null);
        setWillWrap(false);
        document.removeEventListener("mousemove", onMouseMove);
        document.removeEventListener("mouseup", onMouseUp);
        document.removeEventListener("mouseleave", onMouseUp);
        document.body.style.cursor = "";
        document.body.style.userSelect = "";
      };
      
      document.body.style.cursor = "col-resize";
      document.body.style.userSelect = "none";
      document.addEventListener("mousemove", onMouseMove);
      document.addEventListener("mouseup", onMouseUp);
      // Adiciona listener para quando o mouse sai da janela
      document.addEventListener("mouseleave", onMouseUp);
    },
    [stream.id, stream.width, onSetWidth]
  );

  const handleHeightResizeStart = useCallback(
    (e: React.MouseEvent) => {
      e.preventDefault();
      e.stopPropagation();
      
      setIsResizingHeight(true);
      const startY = e.clientY;
      const startHeight = stream.height;
      
      const onMouseMove = (ev: MouseEvent) => {
        // Verificar se o botão esquerdo ainda está pressionado
        if (ev.buttons !== 1) {
          onMouseUp();
          return;
        }
        
        const delta = ev.clientY - startY;
        const newHeight = Math.max(200, Math.min(1080, startHeight + delta));
        
        setResizeHeight(newHeight);
        onSetHeight(stream.id, newHeight);
      };
      
      const onMouseUp = () => {
        setIsResizingHeight(false);
        setResizeHeight(null);
        document.removeEventListener("mousemove", onMouseMove);
        document.removeEventListener("mouseup", onMouseUp);
        document.removeEventListener("mouseleave", onMouseUp);
        document.body.style.cursor = "";
        document.body.style.userSelect = "";
      };
      
      document.body.style.cursor = "row-resize";
      document.body.style.userSelect = "none";
      document.addEventListener("mousemove", onMouseMove);
      document.addEventListener("mouseup", onMouseUp);
      document.addEventListener("mouseleave", onMouseUp);
    },
    [stream.id, stream.height, onSetHeight]
  );

  const handleSaveTitle = () => {
    if (editTitle.trim()) {
      onRename(stream.id, editTitle.trim());
    } else {
      setEditTitle(stream.title);
    }
    setIsEditing(false);
  };

  // Handlers para edição de URL
  const handleConfirmEditUrl = () => {
    const url = editUrl.trim();
    if (!url) {
      setUrlError("Informe uma URL válida");
      return;
    }

    const parsed = parseStreamUrl(url);
    if (!parsed) {
      setUrlError("URL não reconhecida");
      return;
    }

    // Atualiza platform/channelId/isChannel
    try {
      // onUpdate vem das props (passado por useStreams)
      // Mantemos o título atual para não sobrescrever automaticamente
      // O consumidor pode renomear manualmente se quiser
      (onUpdate as any)(stream.id, {
        platform: parsed.platform,
        channelId: parsed.channelId,
        isChannel: parsed.isChannel ?? false,
      });
    } catch (e) {
      console.error('Erro ao atualizar stream:', e);
      setUrlError('Erro ao aplicar nova URL');
      return;
    }

    setIsEditingUrl(false);
    setEditUrl("");
    setUrlError(null);
  };

  const handleCancelEditUrl = () => {
    setIsEditingUrl(false);
    setEditUrl("");
    setUrlError(null);
  };

  return (
    <div
      ref={containerRef}
      draggable={!isResizing}
      onDragStart={(e) => {
        if (isResizing) {
          e.preventDefault();
          return;
        }
        e.dataTransfer.effectAllowed = "move";
        onDragStart(index);
      }}
      onDragOver={(e) => onDragOver(e, index)}
      onDragEnd={onDragEnd}
      className={cn(
        "relative flex flex-col rounded-lg overflow-hidden transition-all duration-300 flex-shrink-0",
        stream.isMain ? "stream-border-main glow-main" : "stream-border-default hover:glow-primary",
        isDragOver && "ring-2 ring-primary ring-offset-2 ring-offset-background",
        willWrap && "ring-2 ring-orange-500 ring-offset-2 ring-offset-background animate-pulse",
        !showControls && isHovering && stream.platform === 'youtube' && "cursor-none"
      )}
      style={{ width: `${stream.width}%`, height: `${stream.height}px`, minWidth: "200px" }}
      onMouseEnter={() => {
        setIsHovering(true);
        setShowControls(true);
        // Cancela o timeout de esconder os controles se o mouse voltar
        if (leaveDelayTimeoutRef.current) {
          clearTimeout(leaveDelayTimeoutRef.current);
          leaveDelayTimeoutRef.current = undefined;
        }
        // Notifica a Index sobre o hover para controlar volumes de outras streams
        if (audioOnHover && !stream.isMain && (stream.platform === 'youtube' || stream.platform === 'kick' || stream.platform === 'twitch')) {
          onHoverChange(stream.id);
        }
      }}
      onMouseMove={() => {
        // Ao mover o mouse, mostra os controles e reinicia o timer (apenas para YouTube)
        if (stream.platform === 'youtube') {
          if (isHovering && !showControls) {
            setShowControls(true);
          }
          resetHideTimer();
        }
      }}
      onMouseLeave={() => {
        setIsHovering(false);
        if (!isResizing) {
          // Adiciona delay de 1.5 segundos antes de esconder os controles
          leaveDelayTimeoutRef.current = setTimeout(() => {
            setShowControls(false);
          }, 1500);
          
          if (hideControlsTimeoutRef.current) {
            clearTimeout(hideControlsTimeoutRef.current);
          }
        }
        // Remove hover quando sai
        if (audioOnHover && hoveredStreamId === stream.id) {
          onHoverChange(null);
        }
      }}
    >
      {/* Header bar */}
      <div className="flex items-center justify-between bg-card px-3 py-1.5 gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <GripVertical className="h-4 w-4 text-muted-foreground shrink-0 cursor-grab" />
          <span className={cn("text-xs font-bold uppercase", platformColorClass)}>
            {getPlatformLabel(stream.platform)}
          </span>
          {isEditing ? (
            <form
              onSubmit={(e) => { e.preventDefault(); handleSaveTitle(); }}
              className="flex items-center gap-1 min-w-0"
            >
              <Input
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                className="h-6 text-sm px-1 py-0 w-32 bg-secondary border-border"
                autoFocus
                onBlur={handleSaveTitle}
                onKeyDown={(e) => {
                  // Previne que teclas no input disparem eventos globais
                  e.stopPropagation();
                  
                  // Permite ESC para cancelar edição
                  if (e.key === 'Escape') {
                    setEditTitle(stream.title);
                    setIsEditing(false);
                  }
                }}
              />
              <Button type="submit" variant="ghost" size="icon" className="h-5 w-5 shrink-0">
                <Check className="h-3 w-3 text-primary" />
              </Button>
            </form>
          ) : (
            <button
              onClick={() => { setEditTitle(stream.title); setIsEditing(true); }}
              className="flex items-center gap-1 min-w-0 group/title hover:text-primary transition-colors"
            >
              <span className="text-sm text-foreground truncate">{stream.title}</span>
              <Pencil className="h-3 w-3 text-muted-foreground opacity-0 group-hover/title:opacity-100 transition-opacity shrink-0" />
            </button>
          )}
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {stream.isMain ? (
            <Star className="h-4 w-4 text-stream-main fill-stream-main" />
          ) : (
            <button
              onClick={toggleMute}
              disabled={audioOnHover && (stream.platform === 'youtube' || stream.platform === 'kick')}
              className={cn(
                "transition-colors hover:text-primary",
                audioOnHover && (stream.platform === 'youtube' || stream.platform === 'kick') && "cursor-not-allowed opacity-50"
              )}
              title={Math.round(animatedDisplayVolume) === 0 ? "Desmutar" : "Mutar"}
            >
              {Math.round(animatedDisplayVolume) === 0 ? (
                <VolumeX className="h-3.5 w-3.5 text-muted-foreground" />
              ) : Math.round(animatedDisplayVolume) < 50 ? (
                <Volume1 className="h-3.5 w-3.5 text-primary" />
              ) : (
                <Volume2 className="h-3.5 w-3.5 text-primary" />
              )}
            </button>
          )}
          
          {/* Botão para editar a URL da stream */}
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8"
            onClick={() => { setEditUrl(''); setUrlError(null); setIsEditingUrl(true); }}
            title="Trocar URL da stream"
          >
            <Pencil className="h-4 w-4" />
          </Button>
        </div>
      </div>

      {/* Stream embed */}
      <div className="flex flex-1">
        <div className={cn(
          "flex-1 relative bg-background",
          !showControls && isHovering && stream.platform === 'youtube' && "cursor-none"
        )}
        style={{ minWidth: "340px" }}
        >
          {stream.platform === 'twitch' ? (
            // Twitch usa Embed API
            <div
              ref={twitchEmbedRef}
              id={`twitch-embed-${stream.id}`}
              className="w-full h-full absolute inset-0"
              style={{ 
                minWidth: "340px", 
                width: "100%",
                // Desabilita pointer events com audio on hover para evitar overlay do player
                pointerEvents: audioOnHover ? 'none' : 'auto'
              }}
            />
          ) : (
            // YouTube e Kick usam iframe
            <iframe
              ref={iframeRef}
              key={stream.id}
              src={embedUrl}
              className="w-full h-full absolute inset-0"
              allow="autoplay; encrypted-media"
              allowFullScreen
              style={{ 
                minWidth: "340px", 
                width: "100%",
                border: "none",
                display: "block",
                visibility: "visible",
                // Desabilita pointer events com audio on hover para evitar overlays de escurecimento dos players
                pointerEvents: audioOnHover ? 'none' : 'auto'
              }}
            />
          )}
        </div>

        {/* Chat panel - só mostra em streams ao vivo */}
        {stream.showChat && chatUrl && (stream.platform !== 'youtube' || isLive) && (
          <div className="w-[340px] shrink-0 border-l border-border">
            <iframe
              src={chatUrl}
              className="w-full h-full"
              style={{ minHeight: "200px" }}
            />
          </div>
        )}
      </div>

      {/* Overlay controls */}
      <div className={cn(
        "absolute bottom-0 left-0 right-0 bg-gradient-to-t from-background/90 to-transparent pt-8 pb-3 px-3 flex flex-col gap-2 transition-opacity duration-300",
        showControls ? "opacity-100" : "opacity-0 pointer-events-none"
      )}>
          {/* Progress bar (apenas para YouTube e não ao vivo) */}
          {stream.platform === 'youtube' && duration > 0 && !isLive && (
            <div className="flex items-center gap-2">
              <span className="text-xs text-muted-foreground w-12 text-right">
                {Math.floor(currentTime / 60)}:{String(Math.floor(currentTime % 60)).padStart(2, '0')}
              </span>
              <Slider
                value={[duration > 0 ? (currentTime / duration) * 100 : 0]}
                onValueChange={(values) => handleSeek(values[0])}
                onPointerDown={handleSeekStart}
                onPointerUp={handleSeekEnd}
                max={100}
                step={0.1}
                className="flex-1"
              />
              <span className="text-xs text-muted-foreground w-12">
                {Math.floor(duration / 60)}:{String(Math.floor(duration % 60)).padStart(2, '0')}
              </span>
            </div>
          )}
          
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1">
              {/* Controles de reprodução (apenas para YouTube) */}
              {stream.platform === 'youtube' && (
                <>
                  {/* Botões de skip - ocultos em largura < 300px */}
                  {containerWidth >= 400 && (
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8"
                      onClick={skipBackward}
                      title="Retroceder 10s (←)"
                    >
                      <SkipBack className="h-4 w-4" />
                    </Button>
                  )}
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8"
                    onClick={togglePlayPause}
                    title={isPlaying ? "Pausar (Espaço)" : "Reproduzir (Espaço)"}
                  >
                    {isPlaying ? (
                      <Pause className="h-4 w-4" />
                    ) : (
                      <Play className="h-4 w-4" />
                    )}
                  </Button>
                  {/* Botões de skip - ocultos em largura < 400px */}
                  {containerWidth >= 400 && (
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8"
                      onClick={skipForward}
                      title="Avançar 10s (→)"
                    >
                      <SkipForward className="h-4 w-4" />
                    </Button>
                  )}
                  
                  {/* Botão "Ao Vivo" quando estiver atrasado */}
                  {isLive && isBehindLive && (
                    <Button
                      variant="default"
                      size={containerWidth < 400 ? "icon" : "sm"}
                      className={cn(
                        "ml-1 bg-red-600 hover:bg-red-700 text-white",
                        containerWidth < 400 ? "h-7 w-7 px-0" : "h-7 px-2"
                      )}
                      onClick={goToLive}
                      title="Voltar ao ao vivo"
                    >
                      <Radio className={containerWidth < 400 ? "h-3 w-3" : "h-3 w-3 mr-1"} />
                      {containerWidth >= 400 && (
                        <span className="text-xs font-bold">AO VIVO</span>
                      )}
                    </Button>
                  )}
                </>
              )}
              
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8"
                onClick={() => onSetMain(stream.id)}
                title={stream.isMain ? "Stream principal" : "Definir como principal"}
              >
                <Star
                  className={cn(
                    "h-4 w-4",
                    stream.isMain ? "text-stream-main fill-stream-main" : "text-muted-foreground"
                  )}
                />
              </Button>
              
              {/* Chat button - só mostra em streams ao vivo */}
              {(stream.platform !== 'youtube' || isLive) && (
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8"
                  onClick={() => onToggleChat(stream.id)}
                  title="Mostrar/ocultar chat"
                >
                  <MessageSquare
                    className={cn(
                      "h-4 w-4",
                      stream.showChat ? "text-primary" : "text-muted-foreground"
                    )}
                  />
                </Button>
              )}
              
              {/* Volume control */}
              {stream.platform === 'kick' ? (
                // Kick: apenas botão de mute/unmute
                <div className="flex items-center gap-1 ml-1">
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8"
                    onClick={toggleMute}
                    disabled={audioOnHover}
                    title={Math.round(animatedDisplayVolume) === 0 ? "Desmutar" : "Mutar"}
                  >
                    {Math.round(animatedDisplayVolume) === 0 ? (
                      <VolumeX className="h-4 w-4 text-muted-foreground" />
                    ) : (
                      <Volume2 className="h-4 w-4 text-primary" />
                    )}
                  </Button>
                  {audioOnHover && (
                    <span className="text-xs text-orange-500 italic" title="Kick: apenas mute/unmute por hover (sem controle fino de volume)">
                      mute
                    </span>
                  )}
                </div>
              ) : (
                // YouTube e Twitch: controle completo de volume
                <div className={cn(
                  "flex items-center gap-2 ml-1 bg-background/60 rounded px-2 py-1",
                  audioOnHover && (stream.platform === 'youtube' || stream.platform === 'twitch') && "opacity-50 cursor-not-allowed"
                )}>
                  <button
                    onClick={toggleMute}
                    disabled={audioOnHover && (stream.platform === 'youtube' || stream.platform === 'twitch')}
                    className={cn(
                      "shrink-0 transition-colors hover:text-primary",
                      audioOnHover && (stream.platform === 'youtube' || stream.platform === 'twitch') && "cursor-not-allowed"
                    )}
                    title={Math.round(animatedDisplayVolume) === 0 ? "Desmutar" : "Mutar"}
                  >
                    {Math.round(animatedDisplayVolume) === 0 ? (
                      <VolumeX className="h-4 w-4 text-muted-foreground" />
                    ) : Math.round(animatedDisplayVolume) < 50 ? (
                      <Volume1 className="h-4 w-4 text-primary" />
                    ) : (
                      <Volume2 className={cn("h-4 w-4", stream.isMain ? "text-stream-main" : "text-primary")} />
                    )}
                  </button>
                  <Slider
                    value={[animatedDisplayVolume]}
                    onValueChange={(values) => handleVolumeChange(values[0])}
                    max={100}
                    step={1}
                    className="w-20"
                    disabled={audioOnHover && (stream.platform === 'youtube' || stream.platform === 'twitch')}
                  />
                  <span className="text-xs text-muted-foreground w-8 text-right">{Math.round(animatedDisplayVolume)}%</span>
                  {audioOnHover && (stream.platform === 'youtube' || stream.platform === 'twitch') && (
                    <span className="text-xs text-orange-500 ml-1 italic" title="Volume controlado por hover no modo Audio on Hover">
                      auto
                    </span>
                  )}
                </div>
              )}
            </div>

            <div className="flex items-center gap-2">
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8 text-destructive hover:text-destructive"
                onClick={() => onRemove(stream.id)}
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </div>

      {/* Width indicator during resize */}
        {isEditingUrl && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
            <div className="bg-card p-6 rounded-lg shadow-lg w-full max-w-md flex flex-col gap-4">
              <h2 className="text-lg font-bold">Trocar URL da stream</h2>
              <Input
                autoFocus
                placeholder="Cole a nova URL do vídeo ou canal"
                value={editUrl}
                onChange={e => { setEditUrl(e.target.value); setUrlError(null); }}
                className="w-full"
              />
              {urlError && <span className="text-sm text-red-500">{urlError}</span>}
              <div className="flex gap-2 justify-end">
                <Button variant="secondary" onClick={handleCancelEditUrl}>Cancelar</Button>
                <Button variant="default" onClick={handleConfirmEditUrl}>Trocar</Button>
              </div>
            </div>
          </div>
        )}
      {resizeWidth !== null && (
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-20 pointer-events-none">
          <div className={cn(
            "px-4 py-2 rounded-lg shadow-lg font-bold text-lg flex flex-col items-center gap-1",
            willWrap 
              ? "bg-orange-500 text-white animate-pulse" 
              : "bg-primary text-primary-foreground"
          )}>
            <div className="flex items-center gap-2">
              {willWrap && <AlertTriangle className="h-5 w-5" />}
              <span>{resizeWidth}%</span>
              {willWrap && <span className="text-sm font-normal">quebrará linha</span>}
            </div>
            {gridColumns > 0 && (
              <span className="text-xs font-normal opacity-80">
                Grid: {gridColumns} coluna{gridColumns > 1 ? 's' : ''}
              </span>
            )}
          </div>
        </div>
      )}

      {/* Height indicator during resize */}
      {resizeHeight !== null && (
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-20 pointer-events-none">
          <div className="px-4 py-2 rounded-lg shadow-lg font-bold text-lg bg-primary text-primary-foreground">
            <span>{resizeHeight}px</span>
          </div>
        </div>
      )}

      {/* Resize handle on right edge */}
      <div
        className="absolute top-0 right-0 w-2 h-full cursor-col-resize z-10 group hover:bg-primary/30 transition-colors"
        onMouseDown={handleResizeStart}
        onClick={(e) => e.stopPropagation()}
        draggable={false}
      >
        <div className="absolute top-1/2 -translate-y-1/2 right-0 w-1 h-8 rounded-full bg-muted-foreground/40 group-hover:bg-primary transition-colors" />
      </div>

      {/* Resize handle on bottom edge */}
      <div
        className="absolute bottom-0 left-0 h-2 w-full cursor-row-resize z-10 group hover:bg-primary/30 transition-colors"
        onMouseDown={handleHeightResizeStart}
        onClick={(e) => e.stopPropagation()}
        draggable={false}
      >
        <div className="absolute left-1/2 -translate-x-1/2 bottom-0 h-1 w-8 rounded-full bg-muted-foreground/40 group-hover:bg-primary transition-colors" />
      </div>
    </div>
  );
}, (prevProps, nextProps) => {
  // Comparação customizada para evitar re-renders desnecessários
  // Retorna true se as props são iguais (não deve re-renderizar)
  // Ignora mudanças apenas no index para evitar re-renders ao trocar posições
  const streamEqual = (
    prevProps.stream.id === nextProps.stream.id &&
    prevProps.stream.platform === nextProps.stream.platform &&
    prevProps.stream.channelId === nextProps.stream.channelId &&
    prevProps.stream.title === nextProps.stream.title &&
    prevProps.stream.isMain === nextProps.stream.isMain &&
    prevProps.stream.showChat === nextProps.stream.showChat &&
    prevProps.stream.width === nextProps.stream.width &&
    prevProps.stream.height === nextProps.stream.height &&
    prevProps.stream.volume === nextProps.stream.volume
  );
  
  const otherPropsEqual = (
    prevProps.totalStreams === nextProps.totalStreams &&
    prevProps.audioOnHover === nextProps.audioOnHover &&
    prevProps.gridColumns === nextProps.gridColumns &&
    prevProps.hoveredStreamId === nextProps.hoveredStreamId &&
    prevProps.isDragOver === nextProps.isDragOver
  );
  
  return streamEqual && otherPropsEqual;
});
