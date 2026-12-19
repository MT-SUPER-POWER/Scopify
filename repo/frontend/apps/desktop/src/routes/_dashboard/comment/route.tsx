import { createFileRoute, Outlet } from "@tanstack/react-router";
import { Suspense } from "react";
import CommentHeaderLoading from "./-header/Loading";
import CommentHeaderSlot from "./-header/Slot";

function CommentLayout() {
  return (
    <div className="relative min-h-screen w-full bg-surface-raised pb-12 font-sans text-content [[data-acrylic-shell=true]_&]:bg-transparent">
      <Suspense fallback={<CommentHeaderLoading />}>
        <CommentHeaderSlot />
      </Suspense>
      <div className="hero-content-transition relative z-10 px-6 pt-6 md:px-8 md:pt-8 lg:px-10 xl:px-12">
        <div className="max-w-4xl">
          <Outlet />
        </div>
      </div>
    </div>
  );
}

export const Route = createFileRoute("/_dashboard/comment")({
  component: CommentLayout,
});
