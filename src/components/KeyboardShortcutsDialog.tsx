import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Keyboard } from "lucide-react";
import { cn } from "@/lib/utils";

interface KeyboardShortcut {
  key: string;
  description: string;
  category: "global" | "player";
}

const shortcuts: KeyboardShortcut[] = [
  // Global
  { key: "F", description: "Entrar/sair da tela cheia", category: "global" },
  { key: "ESC", description: "Sair da tela cheia", category: "global" },
  { key: "?", description: "Mostrar/ocultar atalhos", category: "global" },
  { key: "H", description: "Ativar/desativar Audio on Hover", category: "global" },
  { key: "1-6", description: "Definir número de colunas no grid", category: "global" },
  { key: "0", description: "Modo livre (sem grid)", category: "global" },
  { key: "E", description: "Redistribuir/Equalizar larguras dos players", category: "global" },
  
  // Player (quando hover em um stream)
  { key: "Espaço", description: "Pausar/reproduzir (YouTube)", category: "player" },
  { key: "←", description: "Retroceder 10 segundos (YouTube)", category: "player" },
  { key: "→", description: "Avançar 10 segundos (YouTube)", category: "player" },
  { key: "M", description: "Mutar/desmutar stream", category: "player" },
  { key: "C", description: "Mostrar/ocultar chat", category: "player" },
  { key: "S", description: "Definir como stream principal", category: "player" },
  { key: "+", description: "Aumentar volume em 10%", category: "player" },
  { key: "-", description: "Diminuir volume em 10%", category: "player" },
];

interface KeyboardShortcutsDialogProps {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}

export function KeyboardShortcutsDialog({ open, onOpenChange }: KeyboardShortcutsDialogProps) {
  const globalShortcuts = shortcuts.filter(s => s.category === "global");
  const playerShortcuts = shortcuts.filter(s => s.category === "player");

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        <Button variant="ghost" size="icon" title="Atalhos de teclado (?)">
          <Keyboard className="h-4 w-4" />
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Keyboard className="h-5 w-5" />
            Atalhos de Teclado
          </DialogTitle>
          <DialogDescription>
            Use estes atalhos para controlar o MultiStream de forma rápida
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-6 mt-4">
          {/* Global Shortcuts */}
          <div>
            <h3 className="text-sm font-semibold text-primary mb-3 uppercase tracking-wide">
              Atalhos Globais
            </h3>
            <div className="space-y-2">
              {globalShortcuts.map((shortcut, index) => (
                <div
                  key={index}
                  className="flex items-center justify-between py-2 px-3 rounded-lg bg-muted/50 hover:bg-muted transition-colors"
                >
                  <span className="text-sm text-foreground">{shortcut.description}</span>
                  <kbd className="px-2 py-1 text-xs font-semibold text-foreground bg-background border border-border rounded">
                    {shortcut.key}
                  </kbd>
                </div>
              ))}
            </div>
          </div>

          {/* Player Shortcuts */}
          <div>
            <h3 className="text-sm font-semibold text-primary mb-3 uppercase tracking-wide">
              Controles do Player
            </h3>
            <p className="text-xs text-muted-foreground mb-3 italic">
              * Posicione o mouse sobre um stream para usar estes atalhos
            </p>
            <div className="space-y-2">
              {playerShortcuts.map((shortcut, index) => (
                <div
                  key={index}
                  className="flex items-center justify-between py-2 px-3 rounded-lg bg-muted/50 hover:bg-muted transition-colors"
                >
                  <span className="text-sm text-foreground">{shortcut.description}</span>
                  <kbd className="px-2 py-1 text-xs font-semibold text-foreground bg-background border border-border rounded">
                    {shortcut.key}
                  </kbd>
                </div>
              ))}
            </div>
          </div>

          {/* Tips */}
          <div className="pt-4 border-t border-border">
            <h3 className="text-sm font-semibold text-primary mb-2">💡 Dicas</h3>
            <ul className="text-xs text-muted-foreground space-y-1 list-disc list-inside">
              <li>Arraste os streams para reorganizá-los (troca posição e largura)</li>
              <li>Redimensione streams arrastando a borda direita</li>
              <li>Use o modo Grid para layouts organizados automaticamente</li>
              <li>No modo Audio on Hover, passe o mouse sobre streams secundários para ouvi-los</li>
            </ul>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
