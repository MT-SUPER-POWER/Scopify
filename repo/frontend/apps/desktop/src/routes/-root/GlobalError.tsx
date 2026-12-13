import { I18nProvider } from "@/components/providers/i18n-provider";
import { COLOR_MODE_STORAGE_KEY, ThemeProvider } from "@/components/providers/theme-provider";
import { ErrorFallback } from "@/components/shared/ErrorFallback";
import type { ErrorFallbackProps } from "@/types/shared/errorComponents";

/** 根路由自身出错时的兜底页：此时根布局里的主题与多语言已经失效，需要自带。 */
export default function GlobalError({ error, reset }: ErrorFallbackProps) {
  return (
    <ThemeProvider defaultTheme="dark" storageKey={COLOR_MODE_STORAGE_KEY}>
      <I18nProvider>
        <ErrorFallback error={error} reset={reset} />
      </I18nProvider>
    </ThemeProvider>
  );
}
