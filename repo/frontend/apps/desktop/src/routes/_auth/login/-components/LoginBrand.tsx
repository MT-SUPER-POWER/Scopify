import { ScopifyBrand } from "@/components/shared/ScopifyBrand";
import { useTranslation } from "react-i18next";

export function LoginBrand() {
  const { t } = useTranslation();

  return (
    <div className="mb-6 flex shrink-0 flex-col items-center gap-3 [@media(max-height:600px)]:mb-2 [@media(max-height:600px)]:gap-1">
      <ScopifyBrand
        priority
        className="h-14 gap-3 [@media(max-height:600px)]:h-12"
        iconClassName="size-12"
        wordmarkClassName="text-2xl"
      />
      <p className="text-xs font-medium text-content-subtle [@media(max-height:550px)]:hidden">
        {t("login.page.tagline")}
      </p>
    </div>
  );
}
