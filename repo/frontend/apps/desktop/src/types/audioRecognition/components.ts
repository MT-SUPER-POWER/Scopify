import type { Ref } from "react";

import type { RippleRenderer } from "@/types/audioRecognition/visual";

export interface AudioRecognitionDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export type AudioRippleCanvasHandle = Pick<RippleRenderer, "injectDrop" | "pulseCenter">;

export interface AudioRippleCanvasProps {
  ref?: Ref<AudioRippleCanvasHandle>;
  className?: string;
}
