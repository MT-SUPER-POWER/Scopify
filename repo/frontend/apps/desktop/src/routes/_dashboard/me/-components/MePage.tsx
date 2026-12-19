// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ PACKAGE ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

import { ArrowUpRight, Play, Workflow } from "lucide-react";
import { useState } from "react";
import Image from "@/components/shared/AppImage";
import { MediaHeader } from "@/components/shared/MediaHeader";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useCoverThemeColor } from "@/hooks/playlist/useCoverThemeColor";
import { cn } from "@/lib/utils";
import { MeGamesSection } from "./MeGamesSection";
import { PROFILE_DATA, type SkillItem } from "./meProfileData";

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ UI ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

interface SkillTableSectionProps {
  title: string;
  itemHeader: string;
  skills: SkillItem[];
  hoveredRow: number | null;
  onHoverRow: (id: number | null) => void;
}

function SkillTableSection({
  title,
  itemHeader,
  skills,
  hoveredRow,
  onHoverRow,
}: SkillTableSectionProps) {
  return (
    <section>
      <h2 className="mb-4 text-2xl font-bold tracking-tight text-content">{title}</h2>
      <Table>
        <TableHeader>
          <TableRow className="border-border hover:bg-transparent">
            <TableHead className="w-10 text-center text-content-muted">#</TableHead>
            <TableHead className="text-content-muted">{itemHeader}</TableHead>
            <TableHead className="hidden text-content-muted md:table-cell">方向</TableHead>
            <TableHead className="text-content-muted">熟练度</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {skills.map((skill, index) => (
            <TableRow
              key={skill.id}
              onMouseEnter={() => onHoverRow(skill.id)}
              onMouseLeave={() => onHoverRow(null)}
              className="group cursor-default border-none transition-colors hover:bg-content/6"
            >
              <TableCell className="w-10 text-center text-content-muted tabular-nums">
                {hoveredRow === skill.id ? (
                  <Play size={16} className="mx-auto fill-current text-content" />
                ) : (
                  <span>{index + 1}</span>
                )}
              </TableCell>

              <TableCell>
                <div className="flex items-center gap-3">
                  <div className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-border/60 bg-surface-elevated/80 p-1.5 shadow-xs">
                    {skill.img ? (
                      <Image
                        src={skill.img}
                        alt={skill.name}
                        className={cn(
                          "size-full object-contain",
                          skill.invertOnDark && "dark:invert",
                        )}
                        width={40}
                        height={40}
                      />
                    ) : (
                      <Workflow className="size-5 text-sky-500" aria-hidden="true" />
                    )}
                  </div>
                  <div className="flex min-w-0 flex-col overflow-hidden">
                    <span className="truncate text-base font-medium text-content">
                      {skill.name}
                    </span>
                    <span className="truncate text-sm text-content-muted transition-colors group-hover:text-content">
                      {skill.category}
                    </span>
                  </div>
                </div>
              </TableCell>

              <TableCell className="hidden max-w-62.5 truncate text-sm text-content-muted transition-colors group-hover:text-content md:table-cell">
                {skill.field}
              </TableCell>

              <TableCell className="text-sm font-medium text-content-muted tabular-nums transition-colors group-hover:text-content">
                {skill.proficiency}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </section>
  );
}

export default function MePage() {
  const [hoveredRow, setHoveredRow] = useState<number | null>(null);
  const themeColor = useCoverThemeColor(PROFILE_DATA.avatar);

  return (
    <div className="relative isolate flex min-h-full w-full flex-col bg-surface-raised text-content [[data-acrylic-shell=true]_&]:bg-transparent">
      <MediaHeader
        title={PROFILE_DATA.name}
        label={PROFILE_DATA.type}
        cover={PROFILE_DATA.avatar}
        themeColor={themeColor}
        description={PROFILE_DATA.bio}
      />

      <div className="relative z-10 flex flex-1 flex-col gap-12 px-6 pt-2 pb-20 md:px-8 lg:px-10 xl:px-12">
        <SkillTableSection
          title="编程语言"
          itemHeader="语言"
          skills={PROFILE_DATA.languages}
          hoveredRow={hoveredRow}
          onHoverRow={setHoveredRow}
        />

        <SkillTableSection
          title="框架 & 生态"
          itemHeader="框架"
          skills={PROFILE_DATA.frameworks}
          hoveredRow={hoveredRow}
          onHoverRow={setHoveredRow}
        />

        <SkillTableSection
          title="中间件 & 基础设施"
          itemHeader="组件"
          skills={PROFILE_DATA.middleware}
          hoveredRow={hoveredRow}
          onHoverRow={setHoveredRow}
        />

        <SkillTableSection
          title="开发工具"
          itemHeader="工具"
          skills={PROFILE_DATA.devTools}
          hoveredRow={hoveredRow}
          onHoverRow={setHoveredRow}
        />

        <section>
          <h2 className="mb-4 text-2xl font-bold tracking-tight text-content">项目 & 仓库</h2>
          <div className="grid grid-cols-2 gap-5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
            {PROFILE_DATA.projects.map((project) => (
              <a
                key={project.id}
                href={project.url}
                target="_blank"
                rel="noopener noreferrer"
                className="group acrylic-hover-card block rounded-xl border border-border/60 bg-surface-elevated/60 p-4 transition-all duration-200 hover:bg-surface-sunken/80 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none [[data-acrylic-shell=true]_&]:border-transparent [[data-acrylic-shell=true]_&]:bg-transparent [[data-acrylic-shell=true]_&]:p-3.5"
              >
                <div className="relative mb-4 aspect-square w-full overflow-hidden rounded-lg bg-surface-sunken shadow-md [[data-acrylic-shell=true]_&]:bg-content/6 [[data-acrylic-shell=true]_&]:shadow-none">
                  <Image
                    src={project.img}
                    alt={project.title}
                    width={240}
                    height={240}
                    className="size-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                  />
                  <div className="absolute right-2 bottom-2 translate-y-2 opacity-0 transition-all duration-200 group-hover:translate-y-0 group-hover:opacity-100">
                    <span className="flex size-11 items-center justify-center rounded-full bg-brand text-brand-foreground shadow-brand transition-transform hover:scale-105">
                      <ArrowUpRight size={20} />
                    </span>
                  </div>
                </div>
                <h3 className="mb-1 truncate font-semibold text-content">{project.title}</h3>
                <p className="line-clamp-2 text-sm text-content-muted">{project.desc}</p>
              </a>
            ))}
          </div>
        </section>

        <MeGamesSection games={PROFILE_DATA.games} />
      </div>
    </div>
  );
}
