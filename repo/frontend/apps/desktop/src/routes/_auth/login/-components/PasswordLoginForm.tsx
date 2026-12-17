import { Eye, EyeOff } from "lucide-react";
import type React from "react";
import { useState } from "react";
import { Button } from "@scopify/ui/shadcn/components/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";

import { CountryCodeSelect } from "./CountryCodeSelect";
import { cleanPhoneNumber, validatePassword, validatePhoneNumber } from "@/lib/auth/authValidator";
import type { PasswordLoginFormProps } from "@/types/auth/login";

export function PasswordLoginForm({ isLoading, onSubmit }: PasswordLoginFormProps) {
  const [countryCode, setCountryCode] = useState("86");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const { t } = useTranslation();

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const phoneCheck = validatePhoneNumber(phone, countryCode);
    if (!phoneCheck.valid) {
      toast.warning(phoneCheck.message);
      return;
    }
    const pwdCheck = validatePassword(password);
    if (!pwdCheck.valid) {
      toast.warning(pwdCheck.message);
      return;
    }
    onSubmit(cleanPhoneNumber(phone), password, countryCode);
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="flex flex-1 flex-col justify-between gap-4 py-2 [@media(max-height:540px)]:py-0"
    >
      <div className="flex flex-col gap-2">
        <Label htmlFor="phone" className="text-sm leading-5 font-medium text-content-muted">
          {t("login.form.phoneLabel")}
        </Label>
        <div className="flex gap-2 max-[360px]:gap-1">
          <CountryCodeSelect value={countryCode} onChange={setCountryCode} disabled={isLoading} />
          <Input
            id="phone"
            type="tel"
            autoComplete="tel"
            disabled={isLoading}
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder={t("login.form.phonePlaceholder")}
            className="h-12 flex-1 border-content/10 bg-content/5 text-sm text-content max-[360px]:px-2 max-[360px]:placeholder:text-xs"
          />
        </div>
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="password" className="text-sm leading-5 font-medium text-content-muted">
          {t("login.form.passwordLabel")}
        </Label>
        <div className="group relative">
          <Input
            id="password"
            autoComplete="current-password"
            disabled={isLoading}
            type={showPassword ? "text" : "password"}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder={t("login.form.passwordPlaceholder")}
            className="h-12 border-content/10 bg-content/5 pr-10 text-sm text-content"
          />
          <button
            type="button"
            onClick={() => setShowPassword(!showPassword)}
            aria-label={t("login.form.passwordLabel")}
            aria-pressed={showPassword}
            className="absolute top-1/2 right-3 -translate-y-1/2 text-content-subtle transition-colors outline-none hover:text-content"
          >
            {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
          </button>
        </div>
      </div>
      <Button
        type="submit"
        disabled={isLoading}
        className="hover:scale-1.02 mt-2 h-12 w-full rounded-full bg-brand font-bold text-brand-foreground transition-all hover:bg-brand-hover active:scale-95 disabled:opacity-50"
      >
        {isLoading ? t("login.form.passwordSubmitting") : t("login.form.passwordSubmit")}
      </Button>
    </form>
  );
}
