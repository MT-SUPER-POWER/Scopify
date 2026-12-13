import { useCallback, useEffect, useRef, useState } from "react";
import type { MouseEvent, PointerEvent } from "react";

import type {
  QueryDevtoolsActivePointer,
  QueryDevtoolsCorner,
} from "@/types/query/devtoolsComponents";

const CORNER_STORAGE_KEY = "scopify-query-devtools-corner";
const DRAG_THRESHOLD_PX = 6;

function getCornerAtPoint(clientX: number, clientY: number): QueryDevtoolsCorner {
  const horizontal = clientX < window.innerWidth / 2 ? "left" : "right";
  const vertical = clientY < window.innerHeight / 2 ? "top" : "bottom";

  if (vertical === "top") {
    return horizontal === "left" ? "top-left" : "top-right";
  }

  return horizontal === "left" ? "bottom-left" : "bottom-right";
}

function getSavedCorner(): QueryDevtoolsCorner {
  if (typeof window === "undefined") return "bottom-right";

  const savedCorner = window.localStorage.getItem(CORNER_STORAGE_KEY);
  if (
    savedCorner === "top-left" ||
    savedCorner === "top-right" ||
    savedCorner === "bottom-left" ||
    savedCorner === "bottom-right"
  ) {
    return savedCorner;
  }

  return "bottom-right";
}

export function useQueryDevtoolsCornerSnap() {
  const [corner, setCorner] = useState<QueryDevtoolsCorner>(getSavedCorner);
  const [isDragging, setIsDragging] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const activePointer = useRef<QueryDevtoolsActivePointer | null>(null);
  const suppressClick = useRef(false);

  useEffect(() => {
    window.localStorage.setItem(CORNER_STORAGE_KEY, corner);
  }, [corner]);

  const resetDrag = useCallback(() => {
    if (!activePointer.current) return;
    activePointer.current = null;
    if (ref.current) ref.current.style.translate = "";
    setIsDragging(false);
  }, []);

  useEffect(() => {
    window.addEventListener("blur", resetDrag);
    return () => window.removeEventListener("blur", resetDrag);
  }, [resetDrag]);

  function onPointerDown(event: PointerEvent<HTMLDivElement>) {
    if (event.button !== 0 || !event.isPrimary || activePointer.current) return;
    suppressClick.current = false;
    if (!(event.target instanceof Element)) return;
    const button = event.target.closest(".tsqd-open-btn-container")?.querySelector("button");
    if (!button) return;

    // The glow around the button is also draggable. Keep normal clicks on the native button.
    button.setPointerCapture(event.pointerId);
    activePointer.current = {
      hasDragged: false,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
    };
  }

  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    const pointer = activePointer.current;
    if (!pointer || event.pointerId !== pointer.pointerId) return;

    const dx = event.clientX - pointer.startX;
    const dy = event.clientY - pointer.startY;
    if (!pointer.hasDragged) {
      if (Math.hypot(dx, dy) < DRAG_THRESHOLD_PX) return;
      pointer.hasDragged = true;
      suppressClick.current = true;
      setIsDragging(true);
    }

    // Move the whole launcher without re-rendering the Devtools on every pointer event.
    event.currentTarget.style.translate = `${dx}px ${dy}px`;
  }

  function finishDrag(event: PointerEvent<HTMLDivElement>) {
    const pointer = activePointer.current;
    if (!pointer || event.pointerId !== pointer.pointerId) return;

    if (pointer.hasDragged && event.type === "pointerup") {
      setCorner(getCornerAtPoint(event.clientX, event.clientY));
    }
    resetDrag();
  }

  function onClickCapture(event: MouseEvent<HTMLDivElement>) {
    if (!suppressClick.current || event.detail === 0) return;
    suppressClick.current = false;
    event.preventDefault();
    event.stopPropagation();
  }

  return {
    ref,
    corner,
    isDragging,
    onPointerDown,
    onPointerMove,
    onPointerUp: finishDrag,
    onPointerCancel: finishDrag,
    onLostPointerCapture: finishDrag,
    onClickCapture,
  };
}
