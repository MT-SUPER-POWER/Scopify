import { RecommendedVoiceLists } from "./RecommendedVoiceLists";
import { QueryBoundary } from "@/components/shared/QueryBoundary";
import { HomeSectionPending } from "../HomeSectionPending";
import { useTranslation } from "react-i18next";

export default function HomeVoicesSlot() {
  const { t } = useTranslation();
  return (
    <QueryBoundary
      resetKey="home:voices"
      title={t("home.recommendedVoiceLists")}
      compact
      renderWaiting={() => (
        <HomeSectionPending
          kind="voices"
          titleKey="home.recommendedVoiceLists"
          waitingForConnection
        />
      )}
    >
      <RecommendedVoiceLists />
    </QueryBoundary>
  );
}
