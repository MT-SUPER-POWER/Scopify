import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

type ResolvedTheme = "light" | "dark";
type Theme = ResolvedTheme | "system";

interface ThemeContextValue {
  theme: Theme;
  resolvedTheme: ResolvedTheme;
  systemTheme: ResolvedTheme;
  themes: Theme[];
  setTheme: (theme: string | ((current: Theme) => string)) => void;
}

interface ThemeProviderProps {
  children: ReactNode;
  defaultTheme?: Theme;
  storageKey?: string;
  /** 切换主题时是否临时关闭过渡动画，避免整页颜色渐变。 */
  disableTransitionOnChange?: boolean;
}

const THEMES: Theme[] = ["light", "dark", "system"];
const COLOR_SCHEME_QUERY = "(prefers-color-scheme: dark)";
export const COLOR_MODE_STORAGE_KEY = "scopify-color-mode";

const FALLBACK_THEME_CONTEXT: ThemeContextValue = {
  theme: "system",
  resolvedTheme: "dark",
  systemTheme: "dark",
  themes: THEMES,
  setTheme: () => {},
};

const ThemeContext = createContext<ThemeContextValue>(FALLBACK_THEME_CONTEXT);

function isTheme(value: string): value is Theme {
  return value === "light" || value === "dark" || value === "system";
}

function readSystemTheme(): ResolvedTheme {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return "dark";
  return window.matchMedia(COLOR_SCHEME_QUERY).matches ? "dark" : "light";
}

function readStoredTheme(storageKey: string, fallback: Theme): Theme {
  if (typeof window === "undefined") return fallback;
  try {
    const stored = window.localStorage.getItem(storageKey);
    return stored && isTheme(stored) ? stored : fallback;
  } catch {
    return fallback;
  }
}

function applyTheme(resolved: ResolvedTheme, disableTransition: boolean) {
  const root = document.documentElement;
  let style: HTMLStyleElement | null = null;
  if (disableTransition) {
    style = document.createElement("style");
    style.textContent = "*,*::before,*::after{transition:none!important}";
    document.head.appendChild(style);
  }
  root.classList.remove("light", "dark");
  root.classList.add(resolved);
  root.style.colorScheme = resolved;
  if (style) {
    // 强制样式立即生效后再移除，避免下一帧触发过渡。
    void window.getComputedStyle(document.body).opacity;
    window.setTimeout(() => style.remove(), 1);
  }
}

export function initDocumentTheme(
  storageKey = COLOR_MODE_STORAGE_KEY,
  defaultTheme: Theme = "dark",
) {
  const theme = readStoredTheme(storageKey, defaultTheme);
  const resolved = theme === "system" ? readSystemTheme() : theme;
  applyTheme(resolved, false);
}

export function ThemeProvider({
  children,
  defaultTheme = "system",
  storageKey = "theme",
  disableTransitionOnChange = false,
}: ThemeProviderProps) {
  const [theme, setThemeState] = useState<Theme>(() => readStoredTheme(storageKey, defaultTheme));
  const [systemTheme, setSystemTheme] = useState<ResolvedTheme>(readSystemTheme);
  const resolvedTheme: ResolvedTheme = theme === "system" ? systemTheme : theme;

  useEffect(() => {
    const query = window.matchMedia(COLOR_SCHEME_QUERY);
    const onChange = () => setSystemTheme(query.matches ? "dark" : "light");
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
  }, []);

  // 多个窗口（主窗口、托盘、歌词窗）共用同一份主题设置。
  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key !== storageKey) return;
      setThemeState(readStoredTheme(storageKey, defaultTheme));
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [defaultTheme, storageKey]);

  useEffect(() => {
    applyTheme(resolvedTheme, disableTransitionOnChange);
  }, [disableTransitionOnChange, resolvedTheme]);

  const setTheme = useCallback(
    (next: string | ((current: Theme) => string)) => {
      setThemeState((current) => {
        const raw = typeof next === "function" ? next(current) : next;
        if (!isTheme(raw)) return current;
        try {
          window.localStorage.setItem(storageKey, raw);
        } catch {
          // 存储不可用时仍然更新当前窗口。
        }
        return raw;
      });
    },
    [storageKey],
  );

  const value = useMemo<ThemeContextValue>(
    () => ({ theme, resolvedTheme, systemTheme, themes: THEMES, setTheme }),
    [theme, resolvedTheme, systemTheme, setTheme],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  return useContext(ThemeContext);
}

export default ThemeProvider;
