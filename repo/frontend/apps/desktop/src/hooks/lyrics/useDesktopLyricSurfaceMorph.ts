import { useLayoutEffect, useRef, useState } from "react";
import type { LyricsPreviewSettings } from "@/types/appearance/model";

const EXPAND_MS = 260;
const COLLAPSE_MS = 220;
const EXPAND_EASING = "cubic-bezier(0.22, 1, 0.36, 1)";
const COLLAPSE_EASING = "cubic-bezier(0.4, 0, 0.2, 1)";
const MORPH_PROPERTIES =
  "top, right, bottom, left, border-radius, background-color, border-color, backdrop-filter, box-shadow";

const RESTING_BORDER = "rgb(255 255 255 / 0.1)";
const EXPANDED_BORDER = "rgb(255 255 255 / 0.14)";
const EXPANDED_SHADOW = "inset 0 1px 0 rgb(255 255 255 / 0.08)";

interface ShellInset {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

interface ShellSurface {
  backgroundColor: string;
  borderColor: string;
  backdropFilter: string;
  borderRadius: string;
  boxShadow: string;
}

function toHexBackdropColor(color: string, opacityPercent: number) {
  const clamped = Math.min(100, Math.max(0, opacityPercent));
  const alpha = Math.round((clamped / 100) * 255)
    .toString(16)
    .padStart(2, "0");
  return `${color}${alpha}`;
}

function getExpandedRadius(radius: number) {
  return Math.min(Math.max(radius, 12), 24);
}

function getRestingSurface(settings: LyricsPreviewSettings): ShellSurface {
  return {
    backgroundColor: toHexBackdropColor(settings.backgroundColor, settings.backdropOpacity),
    borderColor: RESTING_BORDER,
    backdropFilter: `blur(${settings.blur}px)`,
    borderRadius: `${settings.radius}px`,
    boxShadow: "none",
  };
}

function getExpandedSurface(settings: LyricsPreviewSettings): ShellSurface {
  return {
    backgroundColor: toHexBackdropColor(
      settings.backgroundColor,
      Math.max(settings.backdropOpacity, 52),
    ),
    borderColor: EXPANDED_BORDER,
    backdropFilter: `blur(${Math.max(settings.blur, 16)}px)`,
    borderRadius: `${getExpandedRadius(settings.radius)}px`,
    boxShadow: EXPANDED_SHADOW,
  };
}

function measureCapsuleInset(root: HTMLElement, capsule: HTMLElement): ShellInset {
  const rootRect = root.getBoundingClientRect();
  const capsuleRect = capsule.getBoundingClientRect();
  return {
    top: Math.max(0, capsuleRect.top - rootRect.top),
    right: Math.max(0, rootRect.right - capsuleRect.right),
    bottom: Math.max(0, rootRect.bottom - capsuleRect.bottom),
    left: Math.max(0, capsuleRect.left - rootRect.left),
  };
}

function applyInset(shell: HTMLElement, inset: ShellInset) {
  shell.style.top = `${inset.top}px`;
  shell.style.right = `${inset.right}px`;
  shell.style.bottom = `${inset.bottom}px`;
  shell.style.left = `${inset.left}px`;
}

function applySurface(shell: HTMLElement, surface: ShellSurface) {
  shell.style.backgroundColor = surface.backgroundColor;
  shell.style.borderColor = surface.borderColor;
  shell.style.backdropFilter = surface.backdropFilter;
  shell.style.borderRadius = surface.borderRadius;
  shell.style.boxShadow = surface.boxShadow;
}

function clearTransition(shell: HTMLElement) {
  shell.style.transition = "none";
}

function setTransition(shell: HTMLElement, durationMs: number, easing: string) {
  shell.style.transitionProperty = MORPH_PROPERTIES;
  shell.style.transitionDuration = `${durationMs}ms`;
  shell.style.transitionTimingFunction = easing;
}

function hideShell(shell: HTMLElement) {
  clearTransition(shell);
  shell.style.opacity = "0";
  shell.style.visibility = "hidden";
}

export function useDesktopLyricSurfaceMorph(expanded: boolean, settings: LyricsPreviewSettings) {
  const rootRef = useRef<HTMLDivElement>(null);
  const capsuleRef = useRef<HTMLDivElement>(null);
  const shellRef = useRef<HTMLDivElement>(null);
  const inFlightRef = useRef(false);
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  const [prevExpanded, setPrevExpanded] = useState(expanded);
  const [collapsing, setCollapsing] = useState(false);

  if (prevExpanded !== expanded) {
    setPrevExpanded(expanded);
    setCollapsing(!expanded);
  }

  const shellVisible = expanded || collapsing;

  useLayoutEffect(() => {
    const root = rootRef.current;
    const capsule = capsuleRef.current;
    const shell = shellRef.current;
    if (!root || !capsule || !shell) return;

    const currentSettings = settingsRef.current;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (expanded) {
      if (!inFlightRef.current) {
        clearTransition(shell);
        applyInset(shell, measureCapsuleInset(root, capsule));
        applySurface(shell, getRestingSurface(currentSettings));
        shell.style.opacity = "1";
        shell.style.visibility = "visible";
        void shell.offsetWidth;
      }

      inFlightRef.current = true;
      if (reducedMotion) {
        clearTransition(shell);
      } else {
        setTransition(shell, EXPAND_MS, EXPAND_EASING);
      }
      applyInset(shell, { top: 0, right: 0, bottom: 0, left: 0 });
      applySurface(shell, getExpandedSurface(currentSettings));
      shell.style.opacity = "1";
      shell.style.visibility = "visible";
      return;
    }

    if (!inFlightRef.current) {
      hideShell(shell);
      setCollapsing(false);
      return;
    }

    if (reducedMotion) {
      inFlightRef.current = false;
      hideShell(shell);
      setCollapsing(false);
      return;
    }

    const inset = measureCapsuleInset(root, capsule);
    setTransition(shell, COLLAPSE_MS, COLLAPSE_EASING);
    applyInset(shell, inset);
    applySurface(shell, getRestingSurface(currentSettings));

    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      window.clearTimeout(timer);
      shell.removeEventListener("transitionend", onTransitionEnd);
      inFlightRef.current = false;
      hideShell(shell);
      setCollapsing(false);
    };

    const onTransitionEnd = (event: TransitionEvent) => {
      if (event.target === shell && event.propertyName === "top") {
        finish();
      }
    };

    shell.addEventListener("transitionend", onTransitionEnd);
    const timer = window.setTimeout(finish, COLLAPSE_MS + 40);

    return () => {
      window.clearTimeout(timer);
      shell.removeEventListener("transitionend", onTransitionEnd);
    };
  }, [expanded]);

  useLayoutEffect(() => {
    if (!expanded) return;
    const shell = shellRef.current;
    if (!shell) return;
    applySurface(
      shell,
      getExpandedSurface({
        ...settingsRef.current,
        backgroundColor: settings.backgroundColor,
        backdropOpacity: settings.backdropOpacity,
        blur: settings.blur,
        radius: settings.radius,
      }),
    );
  }, [
    expanded,
    settings.backgroundColor,
    settings.backdropOpacity,
    settings.blur,
    settings.radius,
  ]);

  return { rootRef, capsuleRef, shellRef, shellVisible };
}
