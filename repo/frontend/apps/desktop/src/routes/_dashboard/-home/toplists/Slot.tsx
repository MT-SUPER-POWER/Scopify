import { ToplistSection } from "./ToplistSection";
import { QueryBoundary } from "@/components/shared/QueryBoundary";
import { HomeSectionPending } from "../HomeSectionPending";
import { useTranslation } from "react-i18next";

export default function HomeToplistsSlot() {
  const { t } = useTranslation();
  return (
    <QueryBoundary
      resetKey="home:toplists"
      title={t("home.toplists")}
      compact
      renderWaiting={() => (
        <HomeSectionPending kind="toplists" titleKey="home.toplists" waitingForConnection />
      )}
    >
      <ToplistSection />
    </QueryBoundary>
  );
}
