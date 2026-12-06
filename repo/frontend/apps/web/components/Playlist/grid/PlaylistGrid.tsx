"use client";

import { useCallback, useEffect, useId } from "react";
import { useFlipReveal } from "@/hooks/playlist/useFlipReveal";
import { useGridWall } from "@/hooks/playlist/useGridWall";
import { usePlaylistViewPlayback } from "@/hooks/playlist/usePlaylistViewPlayback";
import { computeGridPlacement } from "@/lib/playlist/grid/falloff";
import { useLatticePreferences } from "@/store/module/lattice";
import { usePlayerStore } from "@/store/module/player";
import { useTranslation } from "react-i18next";

import type { GridCell } from "@/types/playlist/grid";
import type { PlaylistLatticeProps } from "@/types/playlist/latticeComponents";
import { PlaylistViewTools } from "../lattice/PlaylistViewTools";
import { GridCard } from "./GridCard";

export default function PlaylistGrid({
  tracks,
  title,
  sourceId,
  playbackQueue,
  onTrackPlay,
  onDislikeTrack,
  onClose,
  onModeChange,
}: PlaylistLatticeProps) {
  const { t } = useTranslation();
  const hintId = useId();
  const wall = useGridWall(tracks.length);
  const { panTo, panToCell, fieldRef } = wall;
  const followCurrent = useLatticePreferences((state) => state.followCurrent);
  const lightsOff = useLatticePreferences((state) => state.lightsOff);
  const { currentIndex, isPlaying, playAt } = usePlaylistViewPlayback({
    tracks,
    sourceId,
    onTrackPlay,
    playbackQueue,
  });
  const flip = useFlipReveal(fieldRef, wall.visible, tracks.length > 0, (cell) => {
    const camera = wall.cameraRef.current;
    const view = wall.viewportRef.current;
    const placement = computeGridPlacement(cell, camera, view);
    if (!placement) return null;
    return {
      key: cell.key,
      distance:
        Math.hypot(placement.dx, placement.dy) /
        (Math.hypot(view.width, view.height) / 2 / camera.scale),
    };
  });
  const select = useCallback(
    (cell: GridCell, centered: boolean) => {
      const track = tracks[cell.index];
      if (!track) return;
      if (centered) playAt(cell.index);
      else panToCell(cell);
    },
    [panToCell, playAt, tracks],
  );
  const removeFromQueue = useCallback(
    (index: number) => {
      if (playbackQueue) usePlayerStore.getState().removeQueueItem(index);
    },
    [playbackQueue],
  );
  useEffect(() => {
    fieldRef.current?.focus({ preventScroll: true });
  }, [fieldRef]);
  // Open on the playing track when it belongs to this page, otherwise on the first one. A wall that
  // is flipping into place finishes first, then glides over.
  // biome-ignore lint/correctness/useExhaustiveDependencies: Preserve the existing effect and callback dependencies during the Biome migration.
  useEffect(() => {
    if (flip.settled && currentIndex >= 0) panTo(currentIndex);
    // Only on open; following is the preference below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flip.settled]);
  useEffect(() => {
    if (flip.settled && followCurrent && currentIndex >= 0) panTo(currentIndex);
  }, [flip.settled, followCurrent, currentIndex, panTo]);
  return (
    <section
      data-playlist-view=""
      tabIndex={-1}
      className="group/grid @container absolute inset-0 isolate z-15 overflow-hidden bg-card text-foreground transition-[box-shadow] duration-[260ms] ease-out outline-none data-[lights-off=true]:shadow-[inset_0_0_0_100vmax_rgb(0_0_0/92%)] motion-reduce:transition-none motion-reduce:**:transition-none"
      data-lights-off={lightsOff}
      aria-label={t("playlist.view.grid")}
      aria-describedby={hintId}
      onKeyDown={(event) => wall.onKeyDown(event, onClose, playAt)}
    >
      <PlaylistViewTools
        revealing={flip.toolsFade}
        title={title}
        count={tracks.length}
        canLocate={currentIndex >= 0}
        onLocate={() => panTo(currentIndex)}
        onClose={onClose}
        mode="grid"
        onModeChange={onModeChange}
        hint={t("playlist.grid.hint")}
        onZoom={wall.zoomBy}
        tracks={tracks}
        onLocateTrack={(index) => {
          panTo(index);
          fieldRef.current?.focus({ preventScroll: true });
        }}
      />
      <div
        ref={fieldRef}
        className="absolute inset-0 cursor-grab touch-none overflow-clip overscroll-none outline-none select-none [perspective:1800px] data-[dragging=true]:cursor-grabbing data-[dragging=true]:**:cursor-grabbing"
        aria-label={title}
        tabIndex={0}
        {...wall.pointerHandlers}
      >
        <div
          ref={wall.worldRef}
          className="absolute inset-0 origin-top-left will-change-transform [transform-style:preserve-3d]"
        >
          {wall.visible.map((cell) => {
            const track = tracks[cell.index];
            if (!track) return null;
            return (
              <GridCard
                key={cell.key}
                track={track}
                cell={cell}
                current={cell.index === currentIndex}
                playing={cell.index === currentIndex && isPlaying}
                register={wall.register}
                onSelect={select}
                onPlay={playAt}
                playlistId={playbackQueue ? null : sourceId}
                onRemoveFromQueue={playbackQueue ? removeFromQueue : undefined}
                onDislikeTrack={onDislikeTrack}
                flipPlan={flip.plan}
              />
            );
          })}
        </div>
      </div>
      {/* Vignette that sells the concave screen: the sides fall into shadow, the middle stays lit. */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 z-1 bg-[radial-gradient(ellipse_70%_75%_at_50%_50%,transparent_45%,color-mix(in_oklab,var(--card)_85%,transparent)_100%)] group-data-[lights-off=true]/grid:bg-[radial-gradient(ellipse_70%_75%_at_50%_50%,transparent_45%,rgb(0_0_0/85%)_100%)]"
      />
      {tracks.length === 0 && (
        <div className="absolute inset-x-0 top-14 bottom-0 grid place-content-center text-muted-foreground">
          {t("playlist.table.noSongs")}
        </div>
      )}
      <p id={hintId} className="sr-only">
        {t("playlist.grid.hint")}
      </p>
    </section>
  );
}
