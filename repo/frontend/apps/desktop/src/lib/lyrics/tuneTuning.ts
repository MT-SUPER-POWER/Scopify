import {
  TUNE_CHARACTERS,
  TUNE_SCENE_CHOICES,
  TUNE_SCENES,
  type TuneCharacter,
  type TuneSceneChoice,
  type TuneTuning,
} from "@/types/lyrics/folia/tune";

export const DEFAULT_TUNE_TUNING: TuneTuning = {
  character: "original",
  scene: "auto",
  keywordColors: true,
};

export function normalizeTuneCharacter(value: unknown): TuneCharacter {
  return TUNE_CHARACTERS.find((id) => id === value) ?? DEFAULT_TUNE_TUNING.character;
}

export function normalizeTuneScene(value: unknown): TuneSceneChoice {
  return TUNE_SCENE_CHOICES.find((id) => id === value) ?? DEFAULT_TUNE_TUNING.scene;
}

/**
 * The scene after the one on screen, for the quick control: from 自动 the one after the scene the song picked,
 * and after the last scene back to 自动.
 */
export function nextTuneScene(current: TuneSceneChoice, shown: number | null): TuneSceneChoice {
  if (current === "auto") return TUNE_SCENES[((shown ?? -1) + 1) % TUNE_SCENES.length]!;
  const at = TUNE_SCENES.indexOf(current);
  return at === TUNE_SCENES.length - 1 ? "auto" : TUNE_SCENES[at + 1]!;
}

export function normalizeTuneTuning(stored: unknown): TuneTuning {
  const value =
    stored && typeof stored === "object"
      ? (stored as Partial<Record<keyof TuneTuning, unknown>>)
      : {};
  return {
    character: normalizeTuneCharacter(value.character),
    scene: normalizeTuneScene(value.scene),
    keywordColors:
      typeof value.keywordColors === "boolean"
        ? value.keywordColors
        : DEFAULT_TUNE_TUNING.keywordColors,
  };
}
