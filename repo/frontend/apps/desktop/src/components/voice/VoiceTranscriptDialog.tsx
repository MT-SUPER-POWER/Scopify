import {
  AcrylicAlertDialog,
  AcrylicAlertDialogCancel,
  AcrylicAlertDialogContent,
  AcrylicAlertDialogDescription,
  AcrylicAlertDialogFooter,
  AcrylicAlertDialogHeader,
  AcrylicAlertDialogTitle,
} from "@/components/shared/AcrylicAlertDialog";
import { VoiceTranscriptPanel } from "@/components/voice/VoiceTranscriptPanel";
import { useVoiceTranscriptQuery } from "@/hooks/voice/useVoiceTranscriptQuery";
import { useTranslation } from "react-i18next";

import type { Voice } from "@/types/search/model";

interface VoiceTranscriptDialogProps {
  onOpenChange: (open: boolean) => void;
  open: boolean;
  voice: Voice | null;
}

export function VoiceTranscriptDialog({ onOpenChange, open, voice }: VoiceTranscriptDialogProps) {
  const { t } = useTranslation();
  const transcriptQuery = useVoiceTranscriptQuery(voice?.id ?? null, open);
  const sentences = transcriptQuery.data?.sents ?? [];

  return (
    <AcrylicAlertDialog open={open} onOpenChange={onOpenChange}>
      <AcrylicAlertDialogContent className="flex w-[min(42rem,calc(100%-2rem))] max-w-none flex-col gap-0 overflow-hidden p-0 text-content">
        <AcrylicAlertDialogHeader className="sr-only">
          <AcrylicAlertDialogTitle>
            {voice?.name ?? t("library.voiceTranscript.title")}
          </AcrylicAlertDialogTitle>
          <AcrylicAlertDialogDescription>
            {t("library.voiceTranscript.title")}
          </AcrylicAlertDialogDescription>
        </AcrylicAlertDialogHeader>

        <VoiceTranscriptPanel
          isError={transcriptQuery.isError}
          isLoading={transcriptQuery.isLoading}
          sentences={sentences}
          variant="dialog"
          voice={voice}
        />

        <AcrylicAlertDialogFooter className="border-t border-acrylic-border p-4">
          <AcrylicAlertDialogCancel className="bg-content/5 text-content hover:bg-content/10 hover:text-content">
            {t("common.action.cancel")}
          </AcrylicAlertDialogCancel>
        </AcrylicAlertDialogFooter>
      </AcrylicAlertDialogContent>
    </AcrylicAlertDialog>
  );
}
