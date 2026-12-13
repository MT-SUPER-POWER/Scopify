import { useHome } from "../HomeProvider";
import { HomeSectionPending } from "../HomeSectionPending";

export default function Loading() {
  const { greeting } = useHome();
  return <HomeSectionPending kind="greeting" title={greeting} />;
}
