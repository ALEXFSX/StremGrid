import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Settings, Grid3x3 } from "lucide-react";
import { AppSettings } from "@/types/stream";

interface SettingsTooltipProps {
  settings: AppSettings;
  onToggleAudioOnHover: () => void;
  onSetGridColumns: (columns: number) => void;
}

export function SettingsTooltip({ settings, onToggleAudioOnHover, onSetGridColumns }: SettingsTooltipProps) {
  return (
    <Popover>
      <Tooltip>
        <TooltipTrigger asChild>
          <PopoverTrigger asChild>
            <Button variant="ghost" size="icon" className="h-9 w-9">
              <Settings className="h-5 w-5" />
            </Button>
          </PopoverTrigger>
        </TooltipTrigger>
        <TooltipContent>Configurações</TooltipContent>
      </Tooltip>
      <PopoverContent className="w-72" align="end">
        <div className="space-y-4">
          <h4 className="font-medium text-sm">Configurações</h4>
          
          <div className="flex items-center justify-between gap-3">
            <Label htmlFor="audio-hover" className="text-sm text-muted-foreground leading-snug">
              Ativar áudio ao passar o mouse
            </Label>
            <Switch
              id="audio-hover"
              checked={settings.audioOnHover}
              onCheckedChange={onToggleAudioOnHover}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="grid-columns" className="text-sm text-muted-foreground flex items-center gap-2">
              <Grid3x3 className="h-4 w-4" />
              Grid de Colunas
            </Label>
            <Select
              value={settings.gridColumns.toString()}
              onValueChange={(value) => onSetGridColumns(parseInt(value))}
            >
              <SelectTrigger id="grid-columns" className="h-8">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="0">Livre (sem grid)</SelectItem>
                <SelectItem value="1">1 coluna (100%)</SelectItem>
                <SelectItem value="2">2 colunas (~50%)</SelectItem>
                <SelectItem value="3">3 colunas (~33%)</SelectItem>
                <SelectItem value="4">4 colunas (~25%)</SelectItem>
                <SelectItem value="5">5 colunas (~20%)</SelectItem>
                <SelectItem value="6">6 colunas (~16%)</SelectItem>
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">
              {settings.gridColumns === 0 
                ? "Redimensione livremente os players" 
                : `Players travarão em larguras de ${settings.gridColumns} coluna${settings.gridColumns > 1 ? 's' : ''}`
              }
            </p>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}
