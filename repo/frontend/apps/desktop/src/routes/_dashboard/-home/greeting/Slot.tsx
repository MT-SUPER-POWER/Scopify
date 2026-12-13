import { HomeGreeting } from "./HomeGreeting";
import { useHome } from "../HomeProvider";
import { HomeSectionPending } from "../HomeSectionPending";
import { QueryBoundary } from "@/components/shared/QueryBoundary";

export default function HomeGreetingSlot() {
  const { greeting } = useHome();
  return (
    <QueryBoundary
      resetKey="home:greeting"
      title={greeting}
      compact
      renderWaiting={() => (
        <HomeSectionPending kind="greeting" title={greeting} waitingForConnection />
      )}
    >
      <HomeGreeting />
    </QueryBoundary>
  );
}
