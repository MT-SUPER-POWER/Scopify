import { createFileRoute, Outlet } from "@tanstack/react-router";

function AuthLayout() {
  return (
    <div className="flex min-h-screen w-screen flex-col items-center justify-center overflow-hidden bg-surface p-4 text-content">
      <Outlet />
    </div>
  );
}

export const Route = createFileRoute("/_auth")({
  component: AuthLayout,
});
