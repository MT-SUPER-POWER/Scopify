import { describe, expect, test } from "vitest";

import { acrylicButtonVariants } from "@scopify/ui/scopify/components/acrylic-button";

describe("AcrylicButton primitive", () => {
  test("provides theme-token frosted-glass defaults", () => {
    const defaultClasses = acrylicButtonVariants();
    expect(defaultClasses).toContain("border-acrylic-border");
    expect(defaultClasses).toContain("bg-content/[0.05]");
    expect(defaultClasses).toContain("text-acrylic-foreground");
    expect(defaultClasses).toContain("rounded-xl");
    expect(defaultClasses).toContain("h-9");
  });

  test("supports variant and size parity with native Button", () => {
    expect(acrylicButtonVariants({ variant: "ghost" })).toContain("hover:bg-content/[0.08]");
    expect(acrylicButtonVariants({ variant: "primary" })).toContain("bg-primary");
    expect(acrylicButtonVariants({ variant: "destructive" })).toContain("bg-destructive");

    expect(acrylicButtonVariants({ size: "xs" })).toContain("h-6");
    expect(acrylicButtonVariants({ size: "sm" })).toContain("h-8");
    expect(acrylicButtonVariants({ size: "lg" })).toContain("h-10");
    expect(acrylicButtonVariants({ size: "icon" })).toContain("size-9");
    expect(acrylicButtonVariants({ size: "icon-xs" })).toContain("size-6");
    expect(acrylicButtonVariants({ size: "icon-sm" })).toContain("size-8");
    expect(acrylicButtonVariants({ size: "icon-lg" })).toContain("size-10");
  });
});
