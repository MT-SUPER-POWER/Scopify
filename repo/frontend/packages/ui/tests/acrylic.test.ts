import { describe, expect, test } from "vitest";

import { acrylicVariants } from "@scopify/ui/scopify/components/acrylic";

describe("Acrylic primitive", () => {
  test("provides theme-token frosted-glass base classes and supports elevation/radius variants", () => {
    const defaultClasses = acrylicVariants();
    expect(defaultClasses).toContain("bg-acrylic");
    expect(defaultClasses).toContain("text-acrylic-foreground");
    expect(defaultClasses).toContain("backdrop-blur-[40px]");
    expect(defaultClasses).toContain("backdrop-saturate-[1.3]");
    expect(defaultClasses).toContain("shadow-acrylic");
    expect(defaultClasses).toContain("rounded-[20px]");

    expect(acrylicVariants({ elevation: "floating", radius: "lg" })).toContain(
      "shadow-acrylic-subtle",
    );
    expect(acrylicVariants({ elevation: "floating", radius: "lg" })).toContain("rounded-xl");
    expect(acrylicVariants({ elevation: "flat", radius: "md" })).toContain("rounded-lg");
    expect(acrylicVariants({ elevation: "none", radius: "full" })).toContain("rounded-full");
    expect(acrylicVariants({ elevation: "none", radius: "none" })).toContain("rounded-none");
  });
});
