import type { Ref } from "react";

import type {
  AudioRecognitionErrorCode,
  AudioRecognitionInputMode,
} from "@/types/audioRecognition/model";
import type { RippleRenderer } from "@/types/audioRecognition/visual";

export interface AudioRecognitionDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export interface AudioRecognitionFeedbackProps {
  ref: Ref<HTMLButtonElement>;
  errorCode: AudioRecognitionErrorCode | null;
  inputMode: AudioRecognitionInputMode;
  minDurationMs: number;
  onRetry: () => void;
  onUpload: () => void;
}

export type AudioRippleCanvasHandle = Pick<RippleRenderer, "injectDrop" | "pulseCenter" | "reveal">;

export interface AudioRippleCanvasProps {
  ref?: Ref<AudioRippleCanvasHandle>;
  className?: string;
}
