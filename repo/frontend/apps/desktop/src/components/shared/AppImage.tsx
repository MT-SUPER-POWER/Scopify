import { forwardRef, type ImgHTMLAttributes } from "react";
import { cn } from "@/lib/utils";

export interface ImageProps extends Omit<ImgHTMLAttributes<HTMLImageElement>, "src"> {
  src: string;
  alt: string;
  /** 填满最近的定位祖先。 */
  fill?: boolean;
  priority?: boolean;
}

/** 原生图片封装：统一处理填充模式、异步解码与加载优先级。 */
const Image = forwardRef<HTMLImageElement, ImageProps>(function Image(
  { src, alt, fill, priority, className, loading, decoding, ...rest },
  ref,
) {
  return (
    <img
      ref={ref}
      src={src}
      alt={alt}
      loading={loading ?? (priority ? "eager" : "lazy")}
      decoding={decoding ?? "async"}
      className={cn(fill && "absolute inset-0 size-full", className)}
      {...rest}
    />
  );
});

export default Image;
