"use client";

import { DynamicCodeBlock } from "fumadocs-ui/components/dynamic-codeblock";
import { ShadcnPreview } from "@/components/docs/shadcn-preview";

import { ShadcnThemeScope } from "@/components/theme-prototype/shadcn-theme-scope";
import type { ShadcnExampleProps } from "@/types/component-docs";

export function ShadcnExample({
  align = "center",
  children,
  code,
  direction = "ltr",
  hideCode = false,
  label,
  lang = "tsx",
  name,
  previewClassName,
}: ShadcnExampleProps) {
  return (
    <div className="not-prose my-6 space-y-3">
      {label ? <p className="text-sm text-muted-foreground">{label}</p> : null}
      <ShadcnThemeScope>
        <section className="overflow-hidden rounded-xl border bg-card text-card-foreground shadow-sm">
          <div className="border-b bg-muted/40 px-4 py-2.5">
            <span className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
              Preview
            </span>
          </div>
          <div
            dir={direction}
            data-align={align}
            className={`component-preview-grid flex min-h-36 bg-background/80 p-5 sm:min-h-48 sm:p-8 ${
              align === "start"
                ? "items-start justify-center"
                : align === "end"
                  ? "items-end justify-center"
                  : "items-center justify-center"
            } ${previewClassName ?? ""}`}
          >
            {children ?? (name ? <ShadcnPreview name={name} /> : null)}
          </div>
        </section>
      </ShadcnThemeScope>
      <section aria-label="Example code" className={`space-y-2 ${hideCode ? "hidden" : ""}`}>
        <span className="block text-xs font-semibold tracking-wide text-muted-foreground uppercase">
          Code
        </span>
        <DynamicCodeBlock code={code} lang={lang} codeblock={{ className: "m-0" }} />
      </section>
    </div>
  );
}
