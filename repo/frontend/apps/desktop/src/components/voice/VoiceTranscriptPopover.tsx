import { VoiceTranscriptPanel } from "@/components/voice/VoiceTranscriptPanel";
import {
  AcrylicPopover,
  AcrylicPopoverAnchor,
  AcrylicPopoverContent,
} from "@/components/shared/AcrylicPopover";
import { useVoiceTranscriptQuery } from "@/hooks/voice/useVoiceTranscriptQuery";
import type { Voice } from "@/types/search/model";

interface VoiceTranscriptPopoverProps {
  children: React.ReactNode;
  onOpenChange: (open: boolean) => void;
  open: boolean;
  voice: Voice;
}

export function VoiceTranscriptPopover({
  children,
  onOpenChange,
  open,
  voice,
}: VoiceTranscriptPopoverProps) {
  const transcriptQuery = useVoiceTranscriptQuery(voice.id, open);

  return (
    <AcrylicPopover open={open} onOpenChange={onOpenChange}>
      <AcrylicPopoverAnchor asChild>
        <div className="block min-w-0">{children}</div>
      </AcrylicPopoverAnchor>
      <AcrylicPopoverContent
        align="start"
        sideOffset={8}
        className="w-[min(24rem,calc(100vw-2rem))] p-0"
        onOpenAutoFocus={(event) => event.preventDefault()}
      >
        <VoiceTranscriptPanel
          isError={transcriptQuery.isError}
          isLoading={transcriptQuery.isLoading}
          sentences={transcriptQuery.data?.sents ?? []}
          voice={voice}
        />
      </AcrylicPopoverContent>
    </AcrylicPopover>
  );
}
