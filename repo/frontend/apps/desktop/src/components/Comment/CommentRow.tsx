import Image from "@/components/shared/AppImage";
import Link from "@/components/shared/AppLink";
import { useEffect, useRef, type ReactNode } from "react";
import { EllipsisVertical, Flag, ThumbsUp, Trash2 } from "lucide-react";
import { CommentComposer } from "@/components/Comment/CommentComposer";
import { renderEmojiContent } from "@/components/Comment/renderEmojiContent";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useProviderCapability } from "@/hooks/provider/useActiveProvider";
import { useI18nStore } from "@/store/module/i18n";
import { getSizedImageUrl } from "@/lib/music/imageUrl";
import { cn, formatPlayCount } from "@/lib/utils";
import { useTranslation } from "react-i18next";

import type { CommentRowProps } from "@/types/comment/components";

/** A link to the author's profile when the platform has profiles; plain text otherwise. */
function ProfileLink({
  href,
  className,
  children,
}: {
  href: string | null;
  className?: string;
  children: ReactNode;
}) {
  if (!href) return <span className={className}>{children}</span>;
  return (
    <Link href={href} scroll={false} className={className}>
      {children}
    </Link>
  );
}

/**
 * YouTube 式评论条目：头像、「@昵称 时间」、正文，下方点赞与「回复」。
 * 外层是两列网格：左列头像（有回复时延伸出引导线），右列正文；children 作为后续行
 * 放在右列，用来挂「N 条回复」和展开的回复。
 */
export function CommentRow({
  comment,
  isOwn,
  isReplying,
  canReply,
  canWrite,
  compact = false,
  rootId,
  hasReplies = false,
  highlighted = false,
  onLike,
  onDelete,
  onReplyOpen,
  onReplyCancel,
  onReplySubmit,
  children,
}: CommentRowProps) {
  const { t } = useTranslation();
  const locale = useI18nStore((state) => state.locale);
  const rowRef = useRef<HTMLDivElement>(null);
  const hasProfiles = useProviderCapability("social");

  useEffect(() => {
    if (highlighted) {
      rowRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }, [highlighted]);
  const profileHref =
    hasProfiles && comment.author.id ? `/profile?userId=${comment.author.id}` : null;
  const ipLocation = comment.location ?? undefined;
  const repliedTo = comment.quote;
  // 楼中楼里默认都是回复楼主，只有回复别的回复时才在正文前提一下对象
  const mention =
    compact && repliedTo?.commentId && repliedTo.commentId !== rootId
      ? repliedTo.authorName
      : undefined;
  const showQuote = !compact && repliedTo;
  const timeLabel =
    comment.timeLabel ??
    (comment.createdAt === null
      ? ""
      : new Date(comment.createdAt).toLocaleDateString(locale, { dateStyle: "medium" }));
  const authorLabel = `@${comment.author.name}`;

  return (
    <div
      ref={rowRef}
      data-comment-id={comment.id}
      className={cn(
        "group/comment grid grid-cols-[auto_minmax(0,1fr)]",
        compact ? "gap-x-3" : "gap-x-4",
        highlighted && "-mx-3 rounded-xl bg-brand/10 px-3 py-2 ring-1 ring-brand/30",
      )}
    >
      <div className="row-span-2 flex flex-col items-center">
        <ProfileLink href={profileHref} className="h-fit shrink-0">
          <span
            className={cn(
              "relative block overflow-hidden rounded-full bg-surface-elevated",
              compact ? "size-6" : "size-10",
            )}
          >
            {comment.author.avatarUrl && (
              <Image
                fill
                sizes="40px"
                src={getSizedImageUrl(comment.author.avatarUrl, 120)}
                alt={comment.author.name}
                className="object-cover"
              />
            )}
          </span>
        </ProfileLink>
        {hasReplies && (
          <div className="relative mt-2 w-full flex-1">
            {/* 从头像下方垂直下来，在「N 条回复」行的中线拐弯指向它（该行高 36px） */}
            <span className="absolute top-0 -right-3 bottom-[18px] left-1/2 rounded-bl-xl border-b border-l border-content/20" />
          </div>
        )}
      </div>

      <div className={cn("col-start-2 flex min-w-0", compact ? "gap-3" : "gap-4")}>
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline gap-1.5 text-xs">
            <ProfileLink
              href={profileHref}
              className="truncate text-[13px] font-medium text-content hover:underline"
            >
              {authorLabel}
            </ProfileLink>
            <span className="shrink-0 text-content-muted">{timeLabel}</span>
            {ipLocation && <span className="shrink-0 text-content-subtle">· {ipLocation}</span>}
          </div>

          {showQuote && (
            <p className="mt-1 line-clamp-2 border-l-2 border-content/20 pl-2 text-xs text-content-muted">
              <span className="font-medium text-content/80">@{repliedTo.authorName}</span>{" "}
              {repliedTo.content ?? t("comments.item.deletedComment")}
            </p>
          )}

          <p className="mt-1 text-sm leading-5 break-words whitespace-pre-wrap text-content select-text">
            {mention && <span className="mr-1 text-brand">@{mention}</span>}
            {renderEmojiContent(comment.content)}
          </p>

          <div className="mt-1 -ml-2 flex items-center">
            {canWrite ? (
              <button
                type="button"
                onClick={onLike}
                aria-pressed={comment.liked ?? false}
                aria-label={t(comment.liked ? "common.action.unlike" : "common.action.like")}
                className="flex h-8 items-center gap-1 rounded-full px-2 text-content transition-colors hover:bg-content/10"
              >
                <ThumbsUp className={cn("size-4", comment.liked && "fill-current text-brand")} />
                {comment.likeCount > 0 && (
                  <span className="text-xs text-content-muted tabular-nums">
                    {formatPlayCount(comment.likeCount)}
                  </span>
                )}
              </button>
            ) : (
              <span className="flex h-8 items-center gap-1 px-2 text-content">
                <ThumbsUp className="size-4" />
                {comment.likeCount > 0 && (
                  <span className="text-xs text-content-muted tabular-nums">
                    {formatPlayCount(comment.likeCount)}
                  </span>
                )}
              </span>
            )}
            {canReply && (
              <button
                type="button"
                onClick={onReplyOpen}
                className="ml-1 h-8 rounded-full px-3 text-xs font-medium text-content transition-colors hover:bg-content/10"
              >
                {t("common.action.reply")}
              </button>
            )}
          </div>

          {isReplying && (
            <div className="mt-2">
              <CommentComposer
                compact
                autoFocus
                placeholder={t("comments.input.replyTo", { name: comment.author.name })}
                submitLabel={t("common.action.reply")}
                onSubmit={onReplySubmit}
                onCancel={onReplyCancel}
              />
            </div>
          )}
        </div>

        {canWrite && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                aria-label={t("mv.card.more")}
                className="-mt-1 flex size-9 shrink-0 items-center justify-center rounded-full text-content opacity-0 transition-opacity group-hover/comment:opacity-100 hover:bg-content/10 focus-visible:opacity-100 data-[state=open]:opacity-100"
              >
                <EllipsisVertical className="size-5" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-32">
              {isOwn ? (
                <DropdownMenuItem onClick={onDelete} className="cursor-pointer text-destructive">
                  <Trash2 className="mr-2 size-4 text-destructive" />
                  {t("comments.item.delete")}
                </DropdownMenuItem>
              ) : (
                <DropdownMenuItem className="cursor-pointer">
                  <Flag className="mr-2 size-4" />
                  {t("comments.item.report")}
                </DropdownMenuItem>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>

      {children}
    </div>
  );
}
