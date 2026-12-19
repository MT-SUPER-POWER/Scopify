import { Volume, Volume1, Volume2, VolumeOff } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  AcrylicPopover,
  AcrylicPopoverArrow,
  AcrylicPopoverContent,
  AcrylicPopoverTrigger,
} from "@/components/shared/AcrylicPopover";
import { SmoothSlider } from "@/components/shared/SmoothSlider";
import { cn } from "@/lib/utils";
import { useTranslation } from "react-i18next";

interface VolumeControlProps {
  initialVolume?: number;
  onChange?: (volume: number) => void;
  orientation?: "vertical" | "horizontal";
  variant?: "popup" | "inline"; // 控制显示形态
  className?: string;
}

export const VolumeControl = ({
  initialVolume = 70,
  onChange,
  orientation = "vertical",
  variant = "popup",
  className = "",
}: VolumeControlProps) => {
  const { t } = useTranslation();
  const [volume, setVolume] = useState(initialVolume);
  const [isMuted, setMuted] = useState(false);
  const prevVolumeRef = useRef<number>(initialVolume);
  const [isOpen, setIsOpen] = useState(false);

  const getVolumeIcon = () => {
    if (isMuted || volume === 0) {
      return <VolumeOff className="size-5" />;
    } else if (volume < 33) {
      return <Volume className="size-5" />;
    } else if (volume < 66) {
      return <Volume1 className="size-5" />;
    } else {
      return <Volume2 className="size-5" />;
    }
  };

  const handleVolumeChange = useCallback(
    (newVolume: number) => {
      // 1. 数据清洗：向下传递和本地状态都使用整数
      const roundedVolume = Math.round(newVolume);

      setVolume(roundedVolume);
      if (roundedVolume > 0 && isMuted) {
        setMuted(false);
      }

      onChange?.(roundedVolume);
    },
    [isMuted, onChange],
  );

  // 监听滚轮事件来控制音量
  const handleWheel = useCallback(
    (e: React.WheelEvent<HTMLDivElement>) => {
      // 阻止事件冒泡，防止在调节音量时触发外层容器的滚动
      e.stopPropagation();

      // 设定每次滚动的步长，5% 是比较常见的工程标准
      const step = 5;

      // deltaY < 0 表示向上滚动（放大音量），> 0 表示向下滚动（减小音量）
      const delta = e.deltaY < 0 ? step : -step;

      // 计算新音量并限制在 0-100 之间
      const newVolume = Math.max(0, Math.min(100, volume + delta));

      if (newVolume !== volume) {
        handleVolumeChange(newVolume);
      }
    },
    [volume, handleVolumeChange],
  );

  const handleMuteToggle = () => {
    const nextMuted = !isMuted;
    setMuted(nextMuted);

    if (nextMuted) {
      // 记录静音前的音量
      prevVolumeRef.current = volume > 0 ? volume : prevVolumeRef.current || initialVolume;
      onChange?.(0);
    } else {
      // 恢复静音前的音量
      const restoreVolume = prevVolumeRef.current > 0 ? prevVolumeRef.current : initialVolume;
      setVolume(restoreVolume);
      onChange?.(restoreVolume);
    }
  };

  const volumeLabel = isMuted ? t("ui.unmute") : `${t("ui.volume")}: ${Math.round(volume)}%`;

  // 同步外部 initialVolume 变化
  useEffect(() => {
    setVolume(Math.round(initialVolume));
    if (initialVolume > 0 && isMuted) {
      setMuted(false);
    }
  }, [initialVolume, isMuted]);

  // 1. 内联渲染模式 (Inline)
  if (variant === "inline") {
    return (
      <div
        className={cn("flex w-full items-center gap-3", className)}
        onWheel={handleWheel}
        title={t("shortcuts.scope.volume")}
      >
        <button
          onClick={handleMuteToggle}
          className="shrink-0 cursor-pointer text-content-muted transition-colors hover:text-content"
          aria-label={volumeLabel}
        >
          {getVolumeIcon()}
        </button>

        <div className={orientation === "horizontal" ? "min-w-0 flex-1" : "h-24"}>
          <SmoothSlider
            value={isMuted ? 0 : volume}
            onChange={handleVolumeChange}
            orientation={orientation}
            ariaLabel={t("ui.volume")}
          />
        </div>
      </div>
    );
  }

  // 2. 弹窗渲染模式 (Popup)
  return (
    <AcrylicPopover open={isOpen} onOpenChange={setIsOpen}>
      <div
        className={`relative flex items-center justify-center ${className}`}
        onWheel={handleWheel}
        title={t("shortcuts.scope.volume")}
      >
        <AcrylicPopoverTrigger asChild>
          <button
            type="button"
            className="cursor-pointer text-content-muted transition-colors hover:text-content"
            aria-label={volumeLabel}
          >
            {getVolumeIcon()}
          </button>
        </AcrylicPopoverTrigger>
      </div>
      <AcrylicPopoverContent
        side="top"
        align="center"
        sideOffset={10}
        collisionPadding={12}
        radius="lg"
        onWheel={handleWheel}
        onOpenAutoFocus={(event) => event.preventDefault()}
        className={cn(
          "flex flex-col items-center p-0",
          orientation === "vertical" ? "h-40 w-12 px-1 py-3" : "h-11 w-40 p-3",
        )}
      >
        <button
          type="button"
          onClick={handleMuteToggle}
          className={`mb-2 rounded px-1 text-xs leading-4 font-semibold tabular-nums transition-colors ${
            isMuted || volume === 0
              ? "text-acrylic-muted-foreground line-through hover:text-acrylic-foreground"
              : "text-acrylic-foreground hover:text-primary"
          }`}
          aria-label={volumeLabel}
        >
          {isMuted ? 0 : Math.round(volume)}%
        </button>

        <div className="flex flex-1 items-center justify-center">
          <SmoothSlider
            value={isMuted ? 0 : volume}
            onChange={handleVolumeChange}
            orientation={orientation}
            size={orientation === "vertical" ? 88 : 96}
            ariaLabel={t("ui.volume")}
          />
        </div>
        <AcrylicPopoverArrow />
      </AcrylicPopoverContent>
    </AcrylicPopover>
  );
};

export default VolumeControl;
