import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { type RefObject, useCallback, useEffect, useEffectEvent, useRef, useState } from "react";

import { RECOGNITION_EXIT as timing } from "@/constants/audioRecognition";
import { useSmartRouter } from "@/hooks/core/useSmartRouter";
import { useActiveProvider } from "@/hooks/provider/useActiveProvider";
import { buildMatchSearchKeyword } from "@/lib/audioRecognition/recognitionHelpers";
import { musicQueryKeys } from "@/lib/query/queryKeys";
import { buildSearchUrl } from "@/lib/search/searchCategory";
import { useSearchStore } from "@/store/module/search";
import type {
  AudioRecognitionDialogProps,
  AudioRippleCanvasHandle,
} from "@/types/audioRecognition/components";
import type { RecognitionExitStage, RecognitionRedirect } from "@/types/audioRecognition/model";
import type { PlayerTrack } from "@/types/player/model";

export function useAudioRecognitionRedirect(
  rippleRef: RefObject<AudioRippleCanvasHandle | null>,
  onOpenChange: AudioRecognitionDialogProps["onOpenChange"],
) {
  const provider = useActiveProvider();
  const queryClient = useQueryClient();
  const router = useRouter();
  const { push } = useSmartRouter();
  const started = useRef(false);
  const [target, setTarget] = useState<RecognitionRedirect | null>(null);
  const [stage, setStage] = useState<RecognitionExitStage>("idle");
  const dismiss = useEffectEvent(() => onOpenChange(false));

  const redirectToTrack = useCallback(
    (track: PlayerTrack, source: RecognitionRedirect["source"]) => {
      if (started.current) return;
      const keyword = buildMatchSearchKeyword(track);
      if (!keyword) return;
      started.current = true;

      if (provider.searchOverview) {
        void queryClient.prefetchQuery({
          queryKey: musicQueryKeys.search.overview(provider.provider, keyword),
          queryFn: ({ signal }) => provider.searchOverview!(keyword, signal),
        });
      }

      setTarget({ track, source, keyword, provider: provider.provider });
      if (source === "match" && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        setStage("confirm");
      }
    },
    [provider, queryClient],
  );

  useEffect(() => {
    if (!target) return;
    const isMatch = target.source === "match";
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const maxWait = isMatch ? timing.maxWaitMs : timing.historyMaxWaitMs;
    const deadline = performance.now() + maxWait;
    let frame = 0;
    let timer = 0;
    let finished = false;
    const queryKey = musicQueryKeys.search.overview(target.provider, target.keyword);

    // 请求在命中时已经发出。等勾画完再挂载搜索页，避免主线程布局抢掉旋转的帧。
    const navigate = window.setTimeout(
      () => {
        const search = useSearchStore.getState();
        search.setQuery(target.keyword);
        search.addRecent({ keyword: target.keyword, category: "All" });
        push(buildSearchUrl(target.keyword, "All"));
      },
      isMatch && !motion.matches ? timing.checkDelayMs + timing.checkDurationMs : 0,
    );

    const close = () => {
      if (finished) return;
      finished = true;
      dismiss();
    };

    const impact = () => {
      rippleRef.current?.injectDrop(0.5, 0.5, 0.078, 1.45);
      timer = window.setTimeout(() => {
        const sea = rippleRef.current;
        if (!sea || motion.matches) return close();
        setStage("reveal");
        sea.reveal(timing.revealMs, close);
      }, timing.impactMs);
    };

    const exitWhenReady = () => {
      const location = router.state.resolvedLocation;
      const rendered =
        location?.pathname === "/search" &&
        new URLSearchParams(location.searchStr).get("keywords") === target.keyword;
      // 搜索页挂载时可能接管或重启预取。已有缓存时不必等后台刷新。
      const overview = queryClient.getQueryState(queryKey);
      const loading = overview?.status === "pending" && overview.fetchStatus === "fetching";
      if ((!rendered || loading) && performance.now() < deadline) {
        frame = requestAnimationFrame(exitWhenReady);
        return;
      }
      if (!isMatch || motion.matches) {
        setStage("fade");
        timer = window.setTimeout(close, timing.fadeMs);
        return;
      }
      setStage("dive");
      timer = window.setTimeout(impact, timing.diveMs);
    };

    timer = window.setTimeout(exitWhenReady, isMatch ? timing.confirmMs : timing.historyHoldMs);
    // 最终帧通常由水面通知。窗口隐藏、掉帧或上下文丢失也不能把页面永久遮住。
    const timeout = window.setTimeout(
      close,
      maxWait + timing.diveMs + timing.impactMs + timing.revealMs + 400,
    );
    return () => {
      finished = true;
      cancelAnimationFrame(frame);
      window.clearTimeout(navigate);
      window.clearTimeout(timer);
      window.clearTimeout(timeout);
    };
  }, [push, queryClient, rippleRef, router, target]);

  return { redirectTrack: target?.track, redirectToTrack, stage };
}
