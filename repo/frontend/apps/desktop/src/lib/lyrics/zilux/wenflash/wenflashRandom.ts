export const hashTemperaSeed = (value: string): number => {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
};

export const mixTemperaSeed = (seed: number, salt: number) =>
  Math.imul((Math.trunc(seed) ^ salt) >>> 0, 2654435761) >>> 0;

export const temperaHash01 = (seed: number, index: number, salt: number) =>
  mixTemperaSeed(seed + Math.imul(index + 1, 97), salt) / 4294967296;

export const chooseWithoutRepeat = <T extends string>(
  choices: readonly T[],
  seed: string,
  previous: T | null,
): T => {
  const start = hashTemperaSeed(seed) % choices.length;
  for (let offset = 0; offset < choices.length; offset += 1) {
    const candidate = choices[(start + offset) % choices.length]!;
    if (candidate !== previous) return candidate;
  }
  return choices[start]!;
};
