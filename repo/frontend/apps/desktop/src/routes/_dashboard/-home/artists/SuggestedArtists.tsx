import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useState } from "react";

import { CollapsibleSection } from "../CollapsibleSection";
import { SectionPagination } from "../SectionPagination";
import { GridCard } from "@/components/home/GridCard";
import { HOME_CARD_GRID_CLASS_NAME, HOME_GRID_PAGE_FADE } from "@/constants/homeLayout";
import { useSuspenseFeaturedArtistsQuery } from "@/hooks/home/useHomeQueries";
import { getSizedImageUrl } from "@/lib/music/imageUrl";
import { useSmartRouter } from "@/hooks/core/useSmartRouter";
import { useTranslation } from "react-i18next";

const PAGE_SIZE = 10;

export function SuggestedArtists() {
  const { t } = useTranslation();
  const smartRouter = useSmartRouter();
  const query = useSuspenseFeaturedArtistsQuery();
  const artists = query.data;
  const [isOpen, setIsOpen] = useState(false);
  const [page, setPage] = useState(0);

  const pageCount = Math.max(1, Math.ceil(artists.length / PAGE_SIZE));

  useEffect(() => {
    setPage((currentPage) => Math.min(currentPage, pageCount - 1));
  }, [pageCount]);

  if (artists.length === 0) return null;

  const visibleArtists = isOpen
    ? artists.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE)
    : artists.slice(0, PAGE_SIZE);

  return (
    <section>
      <CollapsibleSection
        open={isOpen}
        onOpenChange={setIsOpen}
        title={
          <h2 className="text-xl font-bold tracking-tight text-content sm:text-2xl">
            {t("home.suggestedArtists")}
          </h2>
        }
        action={
          isOpen && pageCount > 1 ? (
            <SectionPagination currentPage={page} pageCount={pageCount} onPageChange={setPage} />
          ) : null
        }
        collapsedRows={1}
        showTrigger={pageCount > 1}
      >
        <div className="relative overflow-hidden">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={isOpen ? page : 0}
              data-section-grid
              {...HOME_GRID_PAGE_FADE}
              className={HOME_CARD_GRID_CLASS_NAME}
            >
              {visibleArtists.map((artist) => (
                <GridCard
                  key={artist.ref.id}
                  appearance="home"
                  id={artist.ref.id}
                  name={artist.name}
                  coverUrl={getSizedImageUrl(artist.avatarUrl, 300)}
                  isArtist
                  onClick={() => smartRouter.push(`/artist?id=${artist.ref.id}`)}
                />
              ))}
            </motion.div>
          </AnimatePresence>
        </div>
      </CollapsibleSection>
    </section>
  );
}
