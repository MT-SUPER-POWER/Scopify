# 项目结构与拆分原理

> 先读这篇。它回答：Scopify 的代码为什么这样分，一个新页面该怎么拆。组件放哪见 [组件规则](./components.md)，请求和错误边界见 [数据请求与边界](./data-and-boundaries.md)。

本文里未加前缀的 `routes/`、`components/`、`types/`、`hooks/`、`lib/`、`store/`、`constants/` 都相对于 `repo/frontend/apps/desktop/src/`。

## 一句话原理

**`routes/` 的文件结构就是页面的组成图：layout（`route.tsx`）决定放在哪，slot（`-<slot>/Slot.tsx`）决定放什么，page（`index.tsx`）只是随 URL 切换的那一块。**

读一个路由目录，应该一眼看出这个页面由哪些区域组成、各区域在哪、失败和加载各自怎么处理，而不是在一个巨大的 `index.tsx` 或层层转发的组件里找。

## 仓库全貌

```text
repo/
  frontend/
    apps/
      desktop/           Electron 宿主（electron/、shared/）与 React 19 + TanStack Router 渲染层（src/）
      docs/              Next.js + Fumadocs 组件文档与交互预览
    packages/
      ui/                @scopify/ui：共享 UI（shadcn 原生层 + Scopify 扩展层）
      music-domain/      @scopify/music-domain：跨平台音乐领域模型与接口
  backend/
    ncm-api/             网易云音乐后端（submodule），有自己的 AGENTS.md
    qq-music-api/        QQ 音乐后端（submodule）
```

- `desktop/` 由 `electron-vite` 统一构建 Main、Preload 与静态 Renderer（React 19 + TanStack Router + Tailwind CSS v4 + React Compiler），没有服务端运行时，所以**所有页面都是纯客户端渲染**：详情页的 id 放在 query string（`/album?id=`），数据都在客户端通过 TanStack Query 请求。
- Electron Main / Preload 与 Renderer 通过 `repo/frontend/apps/desktop/shared/{contract,notifications}`（`@shared/contract`、`@shared/notifications`）通信，Main 不反向 import `src/` 源码。
- 渲染层路径别名：`@/*` 指向 `repo/frontend/apps/desktop/src/*`，`@shared/*` 指向 `repo/frontend/apps/desktop/shared/*`，优先使用 `@/types/...`、`@/lib/...`、`@/components/...`、`@shared/...`。

## `routes/` 里每种文件管什么

| 文件 | 管什么 | 切换路由时 |
| --- | --- | --- |
| `route.tsx` | 一组路由里不变的外壳与布局：容器与栅格、背景、共享 Provider、区域内导航；通过 `<Outlet />` 承载子路由 | 保持挂载，状态保留 |
| `index.tsx` | 随 URL 变化的主页面 | 切换 |
| `-<slot>/Slot.tsx` | 页面内一个可独立加载、独立失败的业务区域 | 随父组件与 URL 参数重新匹配 |
| `-<slot>/Loading.tsx` | 该区域首次加载时的骨架屏（区域内用 Suspense Query 时） | — |
| `-components/` | 该路由或区块专属的组件，`-` 前缀会被 TanStack Router 忽略（`routeFileIgnorePrefix: "-"`），不会当成路由 | — |
| `_(group)/`（如 `_dashboard/`、`_auth/`） | 无路径布局路由前缀，只用来分组与共享 `route.tsx`，不出现在 URL 里 | — |
| `__root.tsx` 与 `-root/` | 应用根布局与全局错误页 / 404 组件 | — |

## 一个页面怎么拆

按顺序问自己：

1. **这是不随页面变化的外壳或排版吗？**（背景、容器宽度、栅格、间距、标签栏、共享 Provider）→ 写在 `route.tsx`
2. **页面里有几块内容，各有自己的请求、自己的失败范围吗？**→ 每块一个 `-<slot>/Slot.tsx`，由 `route.tsx` 或 `index.tsx` 用 `<Suspense>` 摆放
3. **只有一个请求、一个区域？**→ 不拆 slot，`index.tsx` 直接渲染这个区域，细节放 `-components/`
4. **这是随 URL 切换的主内容吗？**→ `index.tsx`

判断 slot 的标尺是 [数据请求与边界](./data-and-boundaries.md) 里的「独立栏目」：能单独失败、单独重试的业务区域才拆。同一个请求的几张卡片、几乎没有逻辑的小块不拆。

### 例子：评论页

`routes/_dashboard/comment/` 是按这套规则组织的完整例子，从上往下读：

```text
comment/
├── route.tsx               外壳与摆放：<Suspense><CommentHeaderSlot /></Suspense> 在上，<Outlet /> 在评论栏里
├── index.tsx               评论区：QueryBoundary + CommentSection，无资源或不支持时的空状态直接写在这里
└── -header/                头部区域（被 TanStack Router 忽略的 - 前缀目录）
    ├── Slot.tsx            从 URL 读资源 → QueryBoundary → CommentPageHeader
    ├── Loading.tsx         头部骨架屏（CommentHeaderLoading）
    ├── CommentPageHeader.tsx
    ├── CommentHeader.tsx
    └── CommentHeaderSkeleton.tsx
```

## layout（`route.tsx`）与 page（`index.tsx`）的分工规则

1. **排版归 `route.tsx`。** 容器宽度、栅格、间距、背景、渐变、sticky 写在 `route.tsx`；`index.tsx` 和 `Slot.tsx` 不重复写外层容器与背景。
2. **`index.tsx` 不再往下拆壳。** 禁止 `index → XxxPage → XxxContent → XxxSection` 这样每层只传参数的转发；容器与展示成对出现且只有一处使用时，合成一个组件。
3. **共用外壳提到共同的 `route.tsx`。** 一组兄弟路由有相同外壳或导航时，放进它们共同的布局路由组（如 `_dashboard/`、`_library/`），不在每个 `index.tsx` 里各写一遍。
4. **`route.tsx` 避免耦合具体资源参数。** 依赖 `?id=` 的区域放在 `index.tsx` 或 `-<slot>/Slot.tsx`（通过 `@/lib/router/navigation` 的 `useSearchParams` 读取）；`route.tsx` 只放与资源无关的外壳排版。
5. **`index.tsx` / `route.tsx` 里不定义 `type` / `interface`、不写 API 封装与 hook。** 这些分别放 `types/`、`lib/`、`hooks/`。
6. **内容膨胀且集中表达独立功能时才拆分。** 当页面/组件内容变多、且其中某一块是集中表达一个完整功能/独立职责时，再提成组件、hook 或 `-<slot>/`（标准见 [组件规则](./components.md) 的「拆分的标准」）。拆分是为了功能表达清晰集中，不为拆而拆，简单页面留在 `index.tsx` 里完全合理。

## Slot 组合规则（`-<slot>/`）

- **slot 按页面归属放在对应路由目录下**（如首页的 `_dashboard/-home/`、评论页的 `_dashboard/comment/-header/`）。不需要放在 `_dashboard/` 根上让所有子路由承担负担。
- **slot 组件内自检适用性。** 如条件不满足（如缺少资源参数或当前平台不支持），在 `Slot.tsx` 内直接 `return null` 或由外层 `<CapabilityGate>` 拦截。
- **slot 的颗粒度跟随 Query 边界：** 先按业务区域合并，不要一个请求一个 slot。
- **slot 之间不通过 props 传值。** slot 从 URL 或 store 取自己要的东西；多个区域共用的状态（登录账号、播放操作、剧场模式等）放在上层 Provider 或 `store/`，不要让 slot 互相导入。
- **slot 的 `Slot.tsx` 内部使用 `QueryBoundary`。** 不用路由级 `errorComponent` 代替它，因为路由级错误页无法在账号、资源身份变化时按区块独立重置。加载与骨架屏的做法见 [数据请求与边界](./data-and-boundaries.md#slot-与-suspense)。

## 路由切换重建与滚动视口规则

`route.tsx` 负责包裹子路由并在切换页面时保持挂载。只有「必须每次导航都重建」的那一层（如独立滚动视口）才在父级 `route.tsx` 中以 `usePathname()` 作为 `key` 包裹 `<Outlet />`：

| 适合随路由重建 | 例子 |
| --- | --- |
| 每个页面需要独立的滚动容器或视口 | `routes/_dashboard/route.tsx` 中的 `DashboardRouteContent` 用 `<RouteScrollSurface key={pathname}><Outlet /></RouteScrollSurface>`：每次切换路由重建滚动视口，保证历史滚动恢复不会让两个页面共用同一个 DOM |
| 每次进入页面都要重放的进入动画 | 页面淡入 |
| 按页面重置的状态或 effect | 页面级的曝光埋点、一次性提示 |

**不要放进按路由 `key` 重建的包装里：**

- Provider、共享状态、store 订阅：重建会丢失，跨页面的状态应该放外层 `DashboardShell` 或 `__root.tsx`
- 外壳排版（顶栏、侧栏、播放栏）：放 `route.tsx` 外层容器

约定：

- 滚动视口包装只做一层很薄的组件（如 `RouteScrollSurface`），写法见 `routes/_dashboard/route.tsx`
- 不在 `-<slot>/` 目录里套用路由切换重建逻辑
- 系统架构与构建总览见 [architecture.md](../../../docs/architecture.md)

## 非路由代码放哪

类型、hooks、工具、常量、状态一律放全局目录，不散落在路由文件夹里。组件按使用范围分层，见 [组件规则](./components.md)。

| 目录 | 放什么 | 要点 |
| --- | --- | --- |
| `types/<领域>/` | 所有 `interface` / `type` | 先按业务领域建目录（尽量与 `components/` 同名），再分层：`model.ts`（业务实体）、`api.ts`（请求/响应）、`components.ts`（复用的 Props）；更多主题用 `<主题>.ts`、`<主题>Api.ts`。不建 `index.ts` 聚合出口，直接从具体文件导入。根目录只保留 `electron.d.ts` 与 `vite-env.d.ts`。新增类型先查 [types/README.md](../../../repo/frontend/apps/desktop/src/types/README.md) |
| `hooks/<领域>/` | 所有 custom hook | 一个 hook 一个文件，文件名与 hook 同名。逻辑自成一件事、与渲染无关，或被多处复用时提取 |
| `lib/` | 工具函数、API 封装、第三方封装 | `lib/providers/<平台>/api/` 只发请求，`lib/web/` 提供公共请求、环境与错误处理 |
| `constants/` | 静态配置与枚举 | 静态数组超过 10 条放这里 |
| `store/module/` | Zustand 全局状态 | 高频本地状态（播放、音量）用 Zustand，不要用 Query |

Props 类型可以留在组件文件里，除非：被 2 个以上文件引用、字段超过 5 个、或是业务实体。

## 修改前的自检

- 新增页面：我有没有把外壳排版写进了 `index.tsx`？有没有只转发的空壳？
- 新增区域：它是否真的能独立失败、独立重试？是，就拆 `-<slot>/`；不是，就留在 `index.tsx`
- 想在 `route.tsx` 增加按路径重建的状态：外层 `DashboardShell` 是否已经够用？
- 在路由里放了类型、hook 或 API 封装：移到 `types/`、`hooks/`、`lib/`
