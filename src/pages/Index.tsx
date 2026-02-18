import { useState, useRef, useEffect, useCallback } from "react";
import { useStreams } from "@/hooks/useStreams";
import { AddStreamDialog } from "@/components/AddStreamDialog";
import { StreamPanel } from "@/components/StreamPanel";
import { SettingsTooltip } from "@/components/SettingsTooltip";
import { KeyboardShortcutsDialog } from "@/components/KeyboardShortcutsDialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Monitor, Maximize, Minimize, Headphones, Share2 } from "lucide-react";
import { generateShareUrl } from "@/lib/shareUtils";
import { toast } from "sonner";

const Index = () => {
  const {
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
  } = useStreams();

  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showFullscreenHint, setShowFullscreenHint] = useState(false);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [hoveredStreamId, setHoveredStreamId] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const handleDragOver = (e: React.DragEvent, index: number) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    setDragOverIndex(index);
  };

  const handleDragEnd = () => {
    if (dragIndex !== null && dragOverIndex !== null && dragIndex !== dragOverIndex) {
      moveStream(dragIndex, dragOverIndex);
    }
    setDragIndex(null);
    setDragOverIndex(null);
  };

  const toggleFullscreen = useCallback(async () => {
    if (!containerRef.current) return;

    if (!isFullscreen) {
      // Entrar em tela cheia
      try {
        await containerRef.current.requestFullscreen();
        setIsFullscreen(true);
      } catch (error) {
        console.error("Erro ao entrar em tela cheia:", error);
      }
    } else {
      // Sair da tela cheia
      try {
        await document.exitFullscreen();
        setIsFullscreen(false);
      } catch (error) {
        console.error("Erro ao sair da tela cheia:", error);
      }
    }
  }, [isFullscreen]);

  const handleShare = useCallback(async () => {
    if (streams.length === 0) {
      toast.error('Adicione pelo menos uma stream para compartilhar');
      return;
    }

    try {
      const shareUrl = generateShareUrl(streams);
      
      // Copia para clipboard
      await navigator.clipboard.writeText(shareUrl);
      toast.success('Link copiado para a área de transferência!');
    } catch (error) {
      console.error('Erro ao copiar link:', error);
      toast.error('Erro ao copiar link');
    }
  }, [streams]);

  // Detectar quando o usuário sai da tela cheia usando ESC
  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullscreen(!!document.fullscreenElement);
    };

    const handleKeydown = (e: KeyboardEvent) => {
      // Ignora se o usuário estiver digitando em um input ou textarea
      const target = e.target as HTMLElement;
      if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA') {
        return;
      }
      
      // Keyboard shortcuts dialog
      if (e.key === '?' && e.shiftKey) {
        e.preventDefault();
        setShowShortcuts(prev => !prev);
      }
      
      // Fullscreen
      if (e.key === 'f' || e.key === 'F') {
        e.preventDefault();
        toggleFullscreen();
      }
      
      // Audio on Hover
      if (e.key === 'h' || e.key === 'H') {
        e.preventDefault();
        toggleAudioOnHover();
      }
      
      // Grid columns (0-6)
      if (e.key >= '0' && e.key <= '6') {
        e.preventDefault();
        setGridColumns(parseInt(e.key));
      }
      
      //Equalizer/Redistribute widths
      if (e.key === 'e' || e.key === 'E') {
        e.preventDefault();
        redistributeWidths();
      }
    };

    document.addEventListener("fullscreenchange", handleFullscreenChange);
    document.addEventListener("keydown", handleKeydown);
    return () => {
      document.removeEventListener("fullscreenchange", handleFullscreenChange);
      document.removeEventListener("keydown", handleKeydown);
    };
  }, [toggleFullscreen]);

  // Mostrar dica de tela cheia por 5 segundos
  useEffect(() => {
    if (isFullscreen) {
      setShowFullscreenHint(true);
      const timer = setTimeout(() => {
        setShowFullscreenHint(false);
      }, 5000);
      
      return () => clearTimeout(timer);
    } else {
      setShowFullscreenHint(false);
    }
  }, [isFullscreen]);

  // Auto-ajustar alturas dos streams para caber no viewport
  useEffect(() => {
    if (streams.length === 0 || !containerRef.current) {
      return;
    }

    const adjustHeights = () => {
      // Calcular altura disponível
      const viewportHeight = window.innerHeight;
      const headerHeight = isFullscreen ? 0 : 49; // altura aproximada do header
      const padding = isFullscreen ? 16 : 24; // padding do main (p-2 ou p-3)
      const availableHeight = viewportHeight - headerHeight - padding;

      // Organizar streams em linhas baseado nas larguras
      const lines: typeof streams[] = [];
      let currentLine: typeof streams = [];
      let currentLineWidth = 0;

      streams.forEach((stream) => {
        const streamWidth = stream.width;
        
        // Se adicionar este stream ultrapassar 100%, começar nova linha
        if (currentLineWidth > 0 && currentLineWidth + streamWidth > 100) {
          lines.push([...currentLine]);
          currentLine = [stream];
          currentLineWidth = streamWidth;
        } else {
          currentLine.push(stream);
          currentLineWidth += streamWidth;
        }
      });
      
      // Adicionar última linha
      if (currentLine.length > 0) {
        lines.push(currentLine);
      }

      // Se só tem 1 linha, não precisa ajustar
      if (lines.length === 1) {
        return;
      }

      // Calcular altura da primeira linha (mantém a altura atual dos streams)
      const firstLineHeight = Math.max(...lines[0].map(s => s.height));

      // Calcular espaço restante para as outras linhas
      const remainingHeight = availableHeight - firstLineHeight - 12; // 12px gap
      const remainingLines = lines.length - 1;
      const gapBetweenRemainingLines = (remainingLines - 1) * 12;
      const heightPerRemainingLine = (remainingHeight - gapBetweenRemainingLines) / remainingLines;

      // Aplicar alturas
      lines.forEach((line, lineIdx) => {
        line.forEach((stream) => {
          if (lineIdx > 0) {
            // Linhas 2+: calcula baseado no espaço restante
            const newHeight = Math.round(Math.max(200, Math.min(1080, heightPerRemainingLine)));
            if (stream.height !== newHeight) {
              setStreamHeight(stream.id, newHeight);
            }
          }
          // Linha 1: mantém altura atual (não faz nada)
        });
      });
    };

    // Ajustar imediatamente
    adjustHeights();

    // Ajustar quando a janela redimensionar
    window.addEventListener('resize', adjustHeights);
    
    // Cleanup
    return () => {
      window.removeEventListener('resize', adjustHeights);
    };
  }, [streams, isFullscreen, setStreamHeight]);

  return (
    <div ref={containerRef} className="flex flex-col h-screen overflow-hidden bg-background">
      {/* Top bar */}
      <header className={`flex items-center justify-between px-4 py-2 border-b border-border bg-card shrink-0 transition-all ${isFullscreen ? 'hidden' : ''}`}>
        <div className="flex items-center gap-3">
          <Monitor className="h-5 w-5 text-primary" />
          <h1 className="text-lg font-bold tracking-tight">MultiStream</h1>
          <span className="text-xs text-muted-foreground">
            {streams.length} stream{streams.length !== 1 && "s"}
          </span>
          {settings.audioOnHover && (
            <Badge variant="secondary" className="flex items-center gap-1 text-xs animate-in fade-in slide-in-from-left-2">
              <Headphones className="h-3 w-3" />
              Audio on Hover
            </Badge>
          )}
        </div>
        <div className="flex items-center gap-2">
          <KeyboardShortcutsDialog open={showShortcuts} onOpenChange={setShowShortcuts} />
          <Button
            variant="ghost"
            size="icon"
            onClick={handleShare}
            disabled={streams.length === 0}
            title="Compartilhar configuração de streams"
          >
            <Share2 className="h-4 w-4" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            onClick={toggleFullscreen}
            title={isFullscreen ? "Sair da tela cheia" : "Tela cheia"}
          >
            {isFullscreen ? (
              <Minimize className="h-4 w-4" />
            ) : (
              <Maximize className="h-4 w-4" />
            )}
          </Button>
          <AddStreamDialog onAdd={addStream} />
          <SettingsTooltip
            settings={settings}
            onToggleAudioOnHover={toggleAudioOnHover}
            onSetGridColumns={setGridColumns}
          />
        </div>
      </header>

      {/* Stream area */}
      <main className={`flex-1 overflow-hidden transition-all ${isFullscreen ? 'p-2' : 'p-3'}`}>
        {streams.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-center gap-4">
            <Monitor className="h-16 w-16 text-muted-foreground/30" />
            <div>
              <p className="text-xl font-semibold text-muted-foreground">Nenhuma stream adicionada</p>
              <p className="text-sm text-muted-foreground/70 mt-1">
                Clique em "Adicionar Stream" para começar a assistir
              </p>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap gap-3 items-start">
            {streams.map((stream, index) => (
              <StreamPanel
                key={stream.id}
                stream={stream}
                index={index}
                totalStreams={streams.length}
                audioOnHover={settings.audioOnHover}
                gridColumns={settings.gridColumns}
                hoveredStreamId={hoveredStreamId}
                onHoverChange={setHoveredStreamId}
                onRemove={removeStream}
                onSetMain={setMainStream}
                onToggleChat={toggleChat}
                onSetWidth={setStreamWidth}
                onSetHeight={setStreamHeight}
                onSetVolume={setStreamVolume}
                onMove={moveStream}
                onRename={renameStream}
                onUpdate={updateStream}
                onDragStart={setDragIndex}
                onDragOver={handleDragOver}
                onDragEnd={handleDragEnd}
                isDragOver={dragOverIndex === index}
              />
            ))}
          </div>
        )}
      </main>

      {/* Botão flutuante para sair da tela cheia */}
      {showFullscreenHint && (
        <div className="fixed top-4 right-4 z-50 flex items-center gap-2 bg-card/90 backdrop-blur-sm border border-border rounded-lg px-3 py-2 shadow-lg animate-in fade-in slide-in-from-top-2 duration-300">
          <span className="text-xs text-muted-foreground">Pressione F ou ESC para sair</span>
          <Button
            variant="ghost"
            size="icon"
            onClick={toggleFullscreen}
            className="h-7 w-7"
            title="Sair da tela cheia"
          >
            <Minimize className="h-4 w-4" />
          </Button>
        </div>
      )}

      {/* Indicador de Audio on Hover em tela cheia */}
      {isFullscreen && settings.audioOnHover && (
        <div className="fixed top-4 left-4 z-50 bg-card/90 backdrop-blur-sm border border-border rounded-lg px-3 py-2 shadow-lg animate-in fade-in slide-in-from-left-2 duration-300">
          <Badge variant="secondary" className="flex items-center gap-1.5">
            <Headphones className="h-3.5 w-3.5" />
            <span className="text-xs font-medium">Audio on Hover Ativo</span>
          </Badge>
        </div>
      )}
    </div>
  );
};

export default Index;
