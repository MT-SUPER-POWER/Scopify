import { createFileRoute } from "@tanstack/react-router";
import { LoginDevices } from "./-components/LoginDevices";
function LoginDevicesPage() {
  return (
    <main>
      <LoginDevices />
    </main>
  );
}

export const Route = createFileRoute("/_dashboard/setting/devices/")({
  component: LoginDevicesPage,
});
