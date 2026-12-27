import type { Ref } from "react";

import type { AudioHistory } from "@/lib/audioRecognition/audioHistory";
import type { AudioRecognitionPhase } from "@/types/audioRecognition/model";

export interface AudioRecognitionDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export interface AudioRippleCanvasHandle {
  pulseCenter: () => void;
}

export interface AudioRippleCanvasProps {
  ref?: Ref<AudioRippleCanvasHandle>;
  history: AudioHistory;
  phase: AudioRecognitionPhase;
  className?: string;
}
