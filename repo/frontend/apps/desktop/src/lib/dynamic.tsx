import { Suspense, lazy, type ComponentType, type ReactNode } from "react";

type Loaded<P> = ComponentType<P> | { default: ComponentType<P> };

interface DynamicOptions {
  loading?: () => ReactNode;
}

/** 按需加载组件，加载期间显示 `loading`。 */
export default function dynamic<P extends object>(
  loader: () => Promise<Loaded<P>>,
  options: DynamicOptions = {},
): ComponentType<P> {
  const LazyComponent = lazy(async () => {
    const loaded = await loader();
    return typeof loaded === "object" && loaded !== null && "default" in loaded
      ? (loaded as { default: ComponentType<P> })
      : { default: loaded as ComponentType<P> };
  });

  function Dynamic(props: P) {
    return (
      <Suspense fallback={options.loading?.() ?? null}>
        <LazyComponent {...(props as P & React.JSX.IntrinsicAttributes)} />
      </Suspense>
    );
  }
  return Dynamic;
}
