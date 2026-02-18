import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Plus } from "lucide-react";
import { Platform } from "@/types/stream";
import { parseStreamUrl } from "@/lib/streamUtils";

interface AddStreamDialogProps {
  onAdd: (platform: Platform, channelId: string, title: string, isChannel?: boolean) => void;
}

export function AddStreamDialog({ onAdd }: AddStreamDialogProps) {
  const [open, setOpen] = useState(false);
  const [url, setUrl] = useState("");
  const [platform, setPlatform] = useState<Platform>("twitch");
  const [channelId, setChannelId] = useState("");
  const [title, setTitle] = useState("");
  const [mode, setMode] = useState<"url" | "manual">("url");

  const handleAdd = () => {
    if (mode === "url") {
      const parsed = parseStreamUrl(url);
      if (parsed) {
        onAdd(parsed.platform, parsed.channelId, title || parsed.channelId, parsed.isChannel);
        reset();
      }
    } else {
      if (channelId.trim()) {
        // No modo manual, assume que é canal se não parecer um ID de vídeo do YouTube
        const isYouTubeVideoId = platform === 'youtube' && /^[a-zA-Z0-9_-]{11}$/.test(channelId.trim());
        onAdd(platform, channelId.trim(), title || channelId.trim(), !isYouTubeVideoId);
        reset();
      }
    }
  };

  const reset = () => {
    setUrl("");
    setChannelId("");
    setTitle("");
    setOpen(false);
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" className="gap-2">
          <Plus className="h-4 w-4" />
          Adicionar Stream
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Adicionar Stream</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div className="flex gap-2">
            <Button
              variant={mode === "url" ? "default" : "secondary"}
              size="sm"
              onClick={() => setMode("url")}
            >
              Por URL
            </Button>
            <Button
              variant={mode === "manual" ? "default" : "secondary"}
              size="sm"
              onClick={() => setMode("manual")}
            >
              Manual
            </Button>
          </div>

          {mode === "url" ? (
            <div className="space-y-2">
              <Label>URL da Stream</Label>
              <Input
                placeholder="youtube.com/@canal, twitch.tv/canal, kick.com/canal ou vídeo específico"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
              />
              <p className="text-xs text-muted-foreground">
                Suporta URLs de canais (carrega live atual) ou vídeos específicos
              </p>
            </div>
          ) : (
            <>
              <div className="space-y-2">
                <Label>Plataforma</Label>
                <Select value={platform} onValueChange={(v) => setPlatform(v as Platform)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="twitch">Twitch</SelectItem>
                    <SelectItem value="youtube">YouTube</SelectItem>
                    <SelectItem value="kick">Kick</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Canal / Video ID</Label>
                <Input
                  placeholder="Nome do canal ou ID do vídeo"
                  value={channelId}
                  onChange={(e) => setChannelId(e.target.value)}
                />
              </div>
            </>
          )}

          <div className="space-y-2">
            <Label>Título (opcional)</Label>
            <Input
              placeholder="Nome para exibição"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>

          <Button onClick={handleAdd} className="w-full">
            Adicionar
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
