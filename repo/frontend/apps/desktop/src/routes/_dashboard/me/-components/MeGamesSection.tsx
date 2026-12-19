import { ArrowUpRight, Grid3x3, LayoutGrid, Rows3 } from "lucide-react";
import { useMemo, useState } from "react";
import Image from "@/components/shared/AppImage";
import { cn } from "@/lib/utils";
import { GAME_GENRES, type GameGenreId, type GameItem } from "./meProfileData";

type GameLayout = "grouped" | "poster" | "compact";

const LAYOUT_OPTIONS: { id: GameLayout; label: string; icon: typeof Rows3 }[] = [
  { id: "grouped", label: "分组", icon: Rows3 },
  { id: "poster", label: "大海报", icon: LayoutGrid },
  { id: "compact", label: "紧凑", icon: Grid3x3 },
];

function GamePosterCard({ game, compact = false }: { game: GameItem; compact?: boolean }) {
  return (
    <a
      href={game.url}
      target="_blank"
      rel="noopener noreferrer"
      className="group relative block aspect-[2/3] overflow-hidden rounded-2xl border border-border/60 bg-surface-elevated shadow-md transition-all duration-300 hover:-translate-y-1 hover:shadow-xl focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none [[data-acrylic-shell=true]_&]:rounded-xl [[data-acrylic-shell=true]_&]:border-transparent [[data-acrylic-shell=true]_&]:bg-content/6 [[data-acrylic-shell=true]_&]:shadow-none [[data-acrylic-shell=true]_&]:hover:-translate-y-0.5 [[data-acrylic-shell=true]_&]:hover:shadow-none"
    >
      <Image
        src={game.cover}
        alt={game.title}
        width={600}
        height={900}
        className="size-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.05]"
      />
      <div className="pointer-events-none absolute inset-x-3 top-3 flex items-center justify-between gap-2">
        <span className="truncate rounded-full border border-white/15 bg-black/45 px-2.5 py-1 text-[11px] font-medium text-white/90 backdrop-blur-md">
          {game.platform}
        </span>
        <span className="flex size-8 shrink-0 items-center justify-center rounded-full border border-white/15 bg-black/45 text-white opacity-0 backdrop-blur-md transition-opacity duration-200 group-hover:opacity-100">
          <ArrowUpRight size={16} />
        </span>
      </div>
      <div
        className={cn(
          "pointer-events-none absolute inset-x-0 bottom-0 bg-linear-to-t from-black/88 via-black/50 to-transparent",
          compact ? "px-3 pt-12 pb-3" : "px-4 pt-16 pb-4",
        )}
      >
        <h3
          className={cn(
            "truncate font-bold tracking-tight text-white",
            compact ? "text-sm" : "text-lg",
          )}
        >
          {game.title}
        </h3>
        <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-white/75">{game.subtitle}</p>
      </div>
    </a>
  );
}

export function MeGamesSection({ games }: { games: GameItem[] }) {
  const [activeGenre, setActiveGenre] = useState<"all" | GameGenreId>("all");
  const [layout, setLayout] = useState<GameLayout>("grouped");

  const counts = useMemo(() => {
    const map = new Map<GameGenreId, number>();
    for (const game of games) map.set(game.genre, (map.get(game.genre) ?? 0) + 1);
    return map;
  }, [games]);

  const filteredGames = useMemo(
    () => (activeGenre === "all" ? games : games.filter((game) => game.genre === activeGenre)),
    [activeGenre, games],
  );

  const groupedSections = useMemo(
    () =>
      GAME_GENRES.map((genre) => ({
        ...genre,
        items: games.filter((game) => game.genre === genre.id),
      })).filter((section) => section.items.length > 0),
    [games],
  );

  const showGrouped = activeGenre === "all" && layout === "grouped";

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-baseline gap-2.5">
          <h2 className="text-2xl font-bold tracking-tight text-content">常玩游戏</h2>
          <span className="text-sm font-medium text-content-muted tabular-nums">
            {filteredGames.length}
          </span>
        </div>

        <div
          role="group"
          aria-label="切换游戏展柜布局"
          className="inline-flex items-center rounded-xl border border-border/60 bg-content/6 p-0.5"
        >
          {LAYOUT_OPTIONS.map(({ id, label, icon: Icon }) => {
            const active = layout === id;
            return (
              <button
                key={id}
                type="button"
                aria-pressed={active}
                onClick={() => setLayout(id)}
                className={cn(
                  "flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors",
                  active
                    ? "bg-surface-elevated text-content shadow-xs"
                    : "text-content-muted hover:text-content",
                )}
              >
                <Icon className="size-3.5" aria-hidden="true" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          aria-pressed={activeGenre === "all"}
          onClick={() => setActiveGenre("all")}
          className={cn(
            "inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors",
            activeGenre === "all"
              ? "bg-content text-surface"
              : "border border-border/60 bg-surface-elevated/60 text-content-muted hover:bg-surface-sunken/80 hover:text-content",
          )}
        >
          <span>全部</span>
          <span className="tabular-nums opacity-70">{games.length}</span>
        </button>
        {GAME_GENRES.map((genre) => {
          const count = counts.get(genre.id) ?? 0;
          if (count === 0) return null;
          const active = activeGenre === genre.id;
          return (
            <button
              key={genre.id}
              type="button"
              aria-pressed={active}
              onClick={() => setActiveGenre(genre.id)}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors",
                active
                  ? "bg-content text-surface"
                  : "border border-border/60 bg-surface-elevated/60 text-content-muted hover:bg-surface-sunken/80 hover:text-content",
              )}
            >
              <span>{genre.label}</span>
              <span className="tabular-nums opacity-70">{count}</span>
            </button>
          );
        })}
      </div>

      {showGrouped ? (
        <div className="space-y-10">
          {groupedSections.map((section) => (
            <div key={section.id}>
              <h3 className="mb-3 flex items-center gap-2 text-base font-semibold text-content">
                <span>{section.label}</span>
                <span className="text-xs font-normal text-content-muted tabular-nums">
                  {section.items.length}
                </span>
              </h3>
              <div className="grid grid-cols-2 gap-5 sm:grid-cols-3 lg:grid-cols-4">
                {section.items.map((game) => (
                  <GamePosterCard key={game.id} game={game} />
                ))}
              </div>
            </div>
          ))}
        </div>
      ) : layout === "compact" ? (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
          {filteredGames.map((game) => (
            <GamePosterCard key={game.id} game={game} compact />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
          {filteredGames.map((game) => (
            <GamePosterCard key={game.id} game={game} />
          ))}
        </div>
      )}
    </section>
  );
}
