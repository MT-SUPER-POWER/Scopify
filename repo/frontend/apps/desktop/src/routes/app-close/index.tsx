import { createFileRoute } from "@tanstack/react-router";

import { X } from "lucide-react";

import { AppCloseActions } from "./-components/AppCloseActions";
import { AppCloseHeader } from "./-components/AppCloseHeader";
import { AppCloseRememberChoice } from "./-components/AppCloseRememberChoice";
import { useAppCloseState } from "@/hooks/appClose/useAppCloseState";
import { useTranslation } from "react-i18next";

function AppClosePage() {
  const { t } = useTranslation();
  const { isSubmitting, remember, setRemember, submitAction } = useAppCloseState();

  return (
    <>
      <style
        dangerouslySetInnerHTML={{
          __html: `html, body { background-color: transparent !important; }`,
        }}
      />
      <main
        className="size-full overflow-hidden rounded-xl border border-border bg-surface-overlay text-content"
        style={{ WebkitAppRegion: "drag" } as React.CSSProperties}
      >
        <section
          aria-describedby="app-close-description"
          aria-labelledby="app-close-title"
          className="relative flex size-full flex-col items-center justify-center p-8"
          style={{ WebkitAppRegion: "no-drag" } as React.CSSProperties}
        >
          <button
            type="button"
            onClick={() => void submitAction("cancel")}
            className="absolute top-4 right-4 rounded-full p-1.5 text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground"
            aria-label={t("ui.close")}
          >
            <X className="size-4" />
          </button>

          <div className="flex w-full max-w-sm flex-col items-center gap-8">
            <AppCloseHeader title={t("appClose.title")} subtitle={t("appClose.subtitle")} />
            <AppCloseActions
              disabled={isSubmitting}
              minimizeLabel={t("appClose.minimize")}
              exitLabel={t("appClose.exit")}
              onAction={(action) => void submitAction(action)}
            />
            <AppCloseRememberChoice
              checked={remember}
              label={t("appClose.remember")}
              onCheckedChange={setRemember}
            />
          </div>
        </section>
      </main>
    </>
  );
}

export const Route = createFileRoute("/app-close/")({
  component: AppClosePage,
});
