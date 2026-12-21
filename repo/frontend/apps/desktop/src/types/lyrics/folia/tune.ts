export const TUNE_CHARACTERS = [
  "original",
  "chatgpt",
  "claude",
  "deepseek",
  "gemini",
  "folia",
  "kimi",
  "glm",
] as const;

export type TuneCharacter = (typeof TUNE_CHARACTERS)[number];

/** In the order of the runtime's scene numbers: flight 0, hills 1, room 2, snow 3. */
export const TUNE_SCENES = ["flight", "hills", "room", "snow"] as const;

export type TuneScene = (typeof TUNE_SCENES)[number];

export type TuneSceneChoice = "auto" | TuneScene;

export const TUNE_SCENE_CHOICES: readonly TuneSceneChoice[] = ["auto", ...TUNE_SCENES];

/** `keywordColors`: the theme's keyword colours on the lyrics (wordColors), on unless turned off. */
export interface TuneTuning {
  character: TuneCharacter;
  scene: TuneSceneChoice;
  keywordColors: boolean;
}
