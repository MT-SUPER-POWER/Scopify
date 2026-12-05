/**
 * Phase accumulator for Wenflash animations that travel at constant speed for `runSeconds`,
 * smoothly decelerate via a quadratic ease-out over `brakeSeconds`, and freeze cleanly afterwards.
 */
export const wenflashEasedCycles = (
  elapsedSeconds: number,
  cycleSeconds: number,
  runSeconds: number,
  brakeSeconds: number,
): number => {
  if (!(cycleSeconds > 0) || !Number.isFinite(elapsedSeconds)) return 0;
  const elapsed = Math.max(0, elapsedSeconds);
  const rate = 1 / cycleSeconds;
  if (!(runSeconds > 0)) return elapsed * rate;
  if (elapsed <= runSeconds) return elapsed * rate;
  const brake = Math.max(0, brakeSeconds);
  if (brake <= 0) return runSeconds * rate;
  const tau = Math.min(1, (elapsed - runSeconds) / brake);
  const extra = (brake * (1 - Math.pow(1 - tau, 3))) / 3;
  return (runSeconds + extra) * rate;
};
