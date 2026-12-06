"use client";

import { ShadcnPreview } from "@/components/docs/shadcn-preview";
import { ShadcnThemeScope } from "@/components/theme-prototype/shadcn-theme-scope";
import type { ComponentPreviewProps } from "@/types/component-docs";

export function ComponentPreview({ name }: ComponentPreviewProps) {
  return (
    <ShadcnThemeScope className="not-prose my-6">
      <section className="overflow-hidden rounded-xl border bg-card text-card-foreground shadow-sm">
        <div className="flex items-center justify-between border-b bg-muted/40 px-4 py-2.5">
          <span className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
            Interactive preview
          </span>
          <span className="rounded-full border bg-background px-2 py-0.5 font-mono text-[11px] text-muted-foreground">
            shadcn
          </span>
        </div>
        <div className="component-preview-grid flex min-h-52 items-center justify-center bg-background/80 p-8 sm:p-12">
          <ShadcnPreview name={name} />
        </div>
      </section>
    </ShadcnThemeScope>
  );
}
