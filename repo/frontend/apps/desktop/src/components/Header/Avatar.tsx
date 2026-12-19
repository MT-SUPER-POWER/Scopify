import Image from "@/components/shared/AppImage";
import { User } from "lucide-react";
import { ProviderLogo } from "@/components/provider/ProviderLogo";
import { useActiveAccount } from "@/hooks/auth/useProviderAccounts";

/**
 * MockAvatar: 顶部栏头像与登录状态展示组件，显示当前平台的账号
 */
const MockAvatar = () => {
  const account = useActiveAccount();
  const imgSrc = account.profile?.avatarUrl;
  const nickname = account.profile?.nickname;

  if (!account.isLoggedIn)
    // Logged out: the active platform's mark stands in for the avatar.
    return (
      <div className="acrylic-header-btn flex size-10 items-center justify-center rounded-full bg-background shadow-[0_1px_2px_rgb(0_0_0/0.04)] ring-1 ring-black/[0.07] transition-transform hover:scale-105 dark:bg-surface-sunken/80 dark:shadow-none dark:ring-0">
        <ProviderLogo provider={account.provider} className="size-8" />
      </div>
    );

  return (
    <div className="acrylic-header-btn flex size-10 items-center justify-center rounded-full border-[3px] border-border bg-background text-content shadow-[0_1px_2px_rgb(0_0_0/0.04)] transition-transform hover:scale-105 hover:border-content dark:bg-surface-sunken dark:shadow-none">
      <div className="flex size-full items-center justify-center overflow-hidden rounded-full bg-brand">
        {imgSrc ? (
          <Image
            src={imgSrc}
            alt={nickname || "avatar"}
            className="size-full object-cover"
            width={40}
            height={40}
          />
        ) : nickname ? (
          <span className="text-xs font-bold text-brand-foreground">
            {nickname[0]?.toUpperCase() ?? "U"}
          </span>
        ) : (
          <User className="size-5 text-brand-foreground" />
        )}
      </div>
    </div>
  );
};

export default MockAvatar;
