// Adapted from chthollyphile/folia-major v0.8.0 (3b91924f1), AGPL-3.0.
import type { ScratchpadBandProps, ScratchpadSlimProps } from "@/types/scratchpad/folia";
import React, { memo, useMemo } from "react";
import { useScratchpadCovers } from "@/hooks/scratchpad/useScratchpadCovers";
import ScratchpadShape from "./ScratchpadShape";
import {
  SCRATCHPAD_PANEL_BAND_DECOS,
  SCRATCHPAD_TAB_SHAPES,
  scatterBandDecos,
  scatterSlimDecos,
  scratchpadShapeClipPath,
  type ScratchpadDeco,
  type ScratchpadShapeKind,
} from "@/lib/scratchpad/scratchpadLook";

// src/components/app/scratchpad/ScratchpadBand.tsx
// 米白的信息条（设计稿 F）：计数斜块、编号、标题；条内纹理（速记簿网点、历史 60° 斜线、队列上下两排短刻度，标题那一段渐隐）；
// 标题右边的空白里撒一组这一页的几何体——实心、线框、墨色、镂空，和几张裁成这个形状的队列封面（接下来要放的几首）。
// 两种：左缘面板顶上那条（panel，缩成面板宽、右端探出面板）与展开整页的那条（full，横贯整张纸，右端是这一页的按钮，
// 按钮由这一页自己经 actionsRef 那个空位画进来）。另有收起的细纸带（ScratchpadSlim）：另外两页压在底部，点它换过去。
// 纹理与颜色在 scratchpad.css（按抽屉上的 data-page 换）。

/** 装饰用的封面：正在放的那首之后的几首（没有正在放的就从头），有封面的取前 limit 张。 */
const decoStyle = (item: ScratchpadDeco): React.CSSProperties => ({
  left: item.x,
  top: item.y,
  width: item.size,
  height: item.size,
  transform: item.rotate ? `rotate(${item.rotate}deg)` : undefined,
});

const DECO_FILL: Record<Exclude<ScratchpadDeco["style"], "image">, string> = {
  fill: "var(--scratchpad-mark)",
  ink: "var(--scratchpad-ink)",
  hollow: "var(--scratchpad-hollow)",
  wire: "none",
};

/** 一组装饰：封面不够时，那一颗换成墨色的几何体。 */
const Decos: React.FC<{
  shape: ScratchpadShapeKind;
  decos: readonly ScratchpadDeco[];
  covers: readonly string[];
}> = ({ shape, decos, covers }) => {
  const items: Array<{ item: ScratchpadDeco; cover: string | undefined }> = [];
  let coverIndex = 0;
  for (const item of decos) {
    const cover =
      item.style === "image" && covers.length > 0
        ? covers[coverIndex++ % covers.length]
        : undefined;
    items.push({ item, cover });
  }
  return (
    <>
      {items.map(({ item, cover }, key) => {
        if (cover) {
          return (
            <span
              key={key}
              className="scratchpad-band-deco is-cover"
              aria-hidden="true"
              style={{ ...decoStyle(item), clipPath: scratchpadShapeClipPath(shape, item.size) }}
            >
              <img src={cover} alt="" loading="lazy" decoding="async" draggable={false} />
            </span>
          );
        }
        const style = item.style === "image" ? "ink" : item.style;
        return (
          <ScratchpadShape
            key={key}
            kind={shape}
            size={item.size}
            className="scratchpad-band-deco"
            style={{ position: "absolute", ...decoStyle(item) }}
            fill={DECO_FILL[style]}
            stroke={style === "wire" ? "var(--scratchpad-ink)" : undefined}
            strokeWidth={style === "wire" ? 2 : undefined}
          />
        );
      })}
    </>
  );
};

const ScratchpadBand: React.FC<ScratchpadBandProps> = ({
  tab,
  index,
  title,
  count,
  variant = "panel",
  meta,
  width = 0,
  actionsRef,
  link,
}) => {
  const shape = SCRATCHPAD_TAB_SHAPES[tab];
  const full = variant === "full";
  const wide = variant !== "panel";
  const covers = useScratchpadCovers(wide ? 6 : 3);
  // 宽度按 40px 一档取整再撒：窗口拖动改变大小时装饰不跟着每个像素重排。
  const widthStep = Math.round(width / 40) * 40;
  const decos = useMemo(
    () =>
      variant === "panel"
        ? SCRATCHPAD_PANEL_BAND_DECOS[tab]
        : scatterBandDecos(tab, widthStep, variant),
    [tab, variant, widthStep],
  );
  return (
    <div className={`scratchpad-band-wrap is-${variant}`}>
      <div
        className={`scratchpad-band is-${variant}`}
        data-testid="scratchpad-band"
        role="region"
        aria-label={title}
      >
        <span className="scratchpad-band-texture" aria-hidden="true" />
        {wide && <span className="scratchpad-band-skew" aria-hidden="true" />}
        <Decos shape={shape} decos={decos} covers={covers} />
        <div className="scratchpad-band-head">
          <span className="scratchpad-band-count">
            <span>{count}</span>
          </span>
          <span className="scratchpad-band-heading">
            <span className="scratchpad-band-index">
              <span aria-hidden="true">{index}</span>
              {link && (
                <button type="button" className="scratchpad-band-link" onClick={link.onClick}>
                  {link.label}
                </button>
              )}
            </span>
            {wide ? (
              <h2 className="scratchpad-band-title">{title}</h2>
            ) : (
              <span className="scratchpad-band-title">{title}</span>
            )}
            {wide && meta && <span className="scratchpad-band-meta">{meta}</span>}
          </span>
        </div>
        {full && <div className="scratchpad-band-actions" ref={actionsRef} />}
      </div>
    </div>
  );
};

/**
 * 收起的信息条：一条细纸带，整条是换到那一页的按钮。展开整页里压在左下角，左缘面板里压在底部；
 * 字、装饰、纹理按 --scratchpad-slim-shift 往左挪（面板里 160px，展开、收起时跟着纸变，见 scratchpadPaper.ts）。
 */
export const ScratchpadSlim: React.FC<ScratchpadSlimProps> = memo(
  ({ tab, index, title, countLabel, openLabel, ariaLabel, onOpen }) => {
    const shape = SCRATCHPAD_TAB_SHAPES[tab];
    const decos = useMemo(() => scatterSlimDecos(tab), [tab]);
    return (
      <button
        type="button"
        className="scratchpad-slim"
        data-page={tab}
        data-scratchpad-slim={tab}
        aria-label={ariaLabel ?? `${openLabel} · ${title}`}
        onClick={() => onOpen(tab)}
      >
        <span className="scratchpad-band-texture" aria-hidden="true" />
        <Decos shape={shape} decos={decos} covers={[]} />
        <span className="scratchpad-slim-head">
          <ScratchpadShape kind={shape} size={14} fill="var(--scratchpad-mark)" />
          <span className="scratchpad-band-index">{index}</span>
          <span className="scratchpad-slim-title">{title}</span>
          <span className="scratchpad-slim-count">{countLabel}</span>
          <span className="scratchpad-slim-open">{openLabel} ›</span>
        </span>
      </button>
    );
  },
);
ScratchpadSlim.displayName = "ScratchpadSlim";

export default memo(ScratchpadBand);
