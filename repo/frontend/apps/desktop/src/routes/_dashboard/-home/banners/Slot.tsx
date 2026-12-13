import { FeaturedActivitiesCarousel } from "./FeaturedActivitiesCarousel";
import { QueryBoundary } from "@/components/shared/QueryBoundary";

export default function HomeBannersSlot() {
  return (
    <QueryBoundary resetKey="home:banners" compact>
      <FeaturedActivitiesCarousel />
    </QueryBoundary>
  );
}
