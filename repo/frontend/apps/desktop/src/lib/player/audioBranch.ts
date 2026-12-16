/**
 * Keep a fading branch connected until its gain has settled. A silent, unconnected
 * source uses the audio clock, so suspending a context cannot cut a fade short.
 */
export function createAudioBranch(
  context: BaseAudioContext,
  attach: () => () => void,
  tailSeconds = 0.8,
) {
  let detach: (() => void) | null = null;
  let release: ConstantSourceNode | null = null;

  function cancelRelease() {
    if (!release) return;
    release.onended = null;
    release.stop();
    release = null;
  }

  function dispose() {
    cancelRelease();
    detach?.();
    detach = null;
  }

  function setActive(active: boolean) {
    if (active) {
      cancelRelease();
      detach ??= attach();
    } else if (detach && !release) {
      const timer = context.createConstantSource();
      release = timer;
      timer.onended = () => {
        if (release !== timer) return;
        release = null;
        dispose();
      };
      timer.start();
      timer.stop(context.currentTime + tailSeconds);
    }
  }

  return { setActive, dispose };
}
