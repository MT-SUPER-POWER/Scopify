import { Heart, Trash2, X } from "lucide-react";
import { useRef, useState } from "react";
import {
  AcrylicDialog,
  AcrylicDialogContent,
  AcrylicDialogDescription,
  AcrylicDialogTitle,
} from "@/components/shared/AcrylicDialog";
import { useSocialAccount, useSocialComments } from "@/hooks/social/useSocialQueries";
import { useSocialCommentActions, useSocialCommentWriter } from "@/hooks/social/useSocialComments";
import { useRequireLoginAction } from "@/hooks/auth/useRequireLoginAction";
import { uniqueById } from "@/lib/social/normalize";
import { useTranslation } from "react-i18next";
import { useI18nStore } from "@/store/module/i18n";
import type { SocialEventProps, SocialCommentRowProps } from "@/types/social/components";
import type { SocialComment } from "@/types/social/model";
import {
  SocialAuthor,
  SocialAvatar,
  SocialLoadMore,
  SocialLogin,
  SocialState,
} from "@/components/social/SocialPrimitives";
import { SocialCommentsSkeleton } from "@/components/social/SocialCommentsSkeleton";
import { cn } from "@/lib/utils";
import {
  socialActionClass,
  socialActionsClass,
  socialBetweenClass,
  socialButtonClass,
  socialCommentClass,
  socialCounterClass,
  socialDangerClass,
  socialDialogClass,
  socialEventBodyClass,
  socialEventHeaderClass,
  socialIconButtonClass,
  socialMutedClass,
  socialPostTextClass,
  socialPrimaryClass,
  socialRowClass,
  socialSectionTitleClass,
  socialTextareaClass,
} from "@/components/social/socialClasses";

function CommentRow({ event, comment, onReply }: SocialCommentRowProps) {
  const { uid } = useSocialAccount(),
    { t } = useTranslation(),
    locale = useI18nStore((state) => state.locale),
    requireLogin = useRequireLoginAction();
  const actions = useSocialCommentActions(event, comment),
    [deleting, setDeleting] = useState(false);
  return (
    <div className={socialCommentClass}>
      <SocialAvatar user={comment.user} size="small" />
      <div className={socialEventBodyClass}>
        <div className={socialEventHeaderClass}>
          <SocialAuthor user={comment.user} />
          {comment.time > 0 && (
            <time dateTime={new Date(comment.time).toISOString()}>
              {new Date(comment.time).toLocaleString(locale, {
                month: "short",
                day: "numeric",
                hour: "2-digit",
                minute: "2-digit",
              })}
            </time>
          )}
        </div>
        <p className={cn(socialPostTextClass, "text-[14px] leading-1.75")}>{comment.text}</p>
        {comment.reply && (
          <blockquote className="border-l-2 border-foreground/10 pl-3 text-[13px] wrap-anywhere whitespace-pre-wrap text-muted-foreground">
            <SocialAuthor user={comment.reply.user} />：{comment.reply.text}
          </blockquote>
        )}
        <div className={socialActionsClass}>
          <button
            type="button"
            className={socialActionClass}
            onClick={() => void requireLogin(() => onReply(comment))}
          >
            {t("social.reply")}
          </button>
          <button
            type="button"
            className={socialActionClass}
            data-active={comment.liked}
            aria-pressed={comment.liked}
            aria-label={t(comment.liked ? "social.unlike" : "social.like")}
            disabled={actions.liking}
            onClick={() => void requireLogin(() => actions.like.mutate(!comment.liked))}
          >
            <Heart />
            {comment.likes || ""}
          </button>
          {comment.user.id === uid && (
            <button
              type="button"
              className={socialIconButtonClass}
              aria-label={t("social.delete")}
              onClick={() => setDeleting(true)}
            >
              <Trash2 />
            </button>
          )}
        </div>
      </div>
      <AcrylicDialog
        open={deleting}
        onOpenChange={(value) => {
          if (!actions.remove.isPending) setDeleting(value);
        }}
      >
        <AcrylicDialogContent className={socialDialogClass}>
          <AcrylicDialogTitle>{t("social.deleteComment")}</AcrylicDialogTitle>
          <AcrylicDialogDescription>{t("social.deleteCommentHint")}</AcrylicDialogDescription>
          <div className={cn(socialRowClass, "justify-end")}>
            <button
              type="button"
              className={socialButtonClass}
              disabled={actions.remove.isPending}
              onClick={() => setDeleting(false)}
            >
              {t("social.cancel")}
            </button>
            <button
              type="button"
              className={cn(socialButtonClass, socialDangerClass)}
              disabled={actions.remove.isPending}
              onClick={() =>
                actions.remove.mutate(undefined, { onSuccess: () => setDeleting(false) })
              }
            >
              {t("social.delete")}
            </button>
          </div>
        </AcrylicDialogContent>
      </AcrylicDialog>
    </div>
  );
}
export function SocialComments({ event }: SocialEventProps) {
  const { t } = useTranslation(),
    { uid } = useSocialAccount();
  const query = useSocialComments(event.threadId),
    write = useSocialCommentWriter(event);
  const [text, setText] = useState(""),
    [reply, setReply] = useState<SocialComment>(),
    input = useRef<HTMLTextAreaElement>(null);
  const comments = uniqueById(query.data?.pages.flatMap((page) => page.items) ?? []);
  if (!uid) return <SocialLogin />;
  if (!event.threadId) return <SocialState empty={t("social.commentUnavailable")} />;
  async function submit() {
    if (!text.trim() || write.isPending) return;
    try {
      await write.mutateAsync({ text: text.trim(), reply: reply?.id });
      setText("");
      setReply(undefined);
    } catch {
      /* Preserve reply target and text. */
    }
  }
  return (
    <section id="social-comments" className="scroll-mt-8">
      <h2 className={cn(socialSectionTitleClass, "mt-6")}>
        {t("social.comments")}{" "}
        <span className={socialMutedClass}>{query.data?.pages[0]?.total ?? event.comments}</span>
      </h2>
      <form
        className="border-b border-foreground/10 py-5"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        {reply && (
          <div className={socialBetweenClass}>
            <span className={socialMutedClass}>
              {t("social.replyTo", { name: reply.user.name })}
            </span>
            <button
              type="button"
              className={socialIconButtonClass}
              aria-label={t("social.cancel")}
              disabled={write.isPending}
              onClick={() => setReply(undefined)}
            >
              <X />
            </button>
          </div>
        )}
        <textarea
          ref={input}
          rows={2}
          className={socialTextareaClass}
          disabled={write.isPending}
          maxLength={140}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={t("social.commentPlaceholder")}
          aria-label={t("social.commentPlaceholder")}
        />
        <div className={cn(socialRowClass, "justify-end")}>
          <span className={socialCounterClass}>{text.length}/140</span>
          <button
            type="submit"
            className={cn(socialButtonClass, socialPrimaryClass)}
            disabled={write.isPending || !text.trim()}
          >
            {t(write.isPending ? "social.sending" : "social.send")}
          </button>
        </div>
      </form>
      <SocialState
        loading={query.isPending}
        skeleton={<SocialCommentsSkeleton variant="page" />}
        error={query.isError && !comments.length}
        empty={!comments.length ? t("social.emptyComments") : undefined}
        onRetry={() => void query.refetch()}
      >
        {comments.map((comment) => (
          <CommentRow
            key={comment.id}
            event={event}
            comment={comment}
            onReply={(value) => {
              setReply(value);
              input.current?.focus();
            }}
          />
        ))}
        <SocialLoadMore
          more={query.hasNextPage}
          pending={query.isFetching}
          error={query.isError}
          onLoad={() => void (query.isRefetchError ? query.refetch() : query.fetchNextPage())}
        />
      </SocialState>
    </section>
  );
}
