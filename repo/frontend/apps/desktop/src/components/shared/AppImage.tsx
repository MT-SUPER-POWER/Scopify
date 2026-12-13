import { forwardRef, type ImgHTMLAttributes } from "react";
import { cn } from "@/lib/utils";

export interface StaticImageData {
  src: string;
  height: number;
  width: number;
  blurDataURL?: string;
}

export interface ImageProps extends Omit<ImgHTMLAttributes<HTMLImageElement>, "src"> {
  src: string | StaticImageData;
  alt: string;
  /** 填满最近的定位祖先。 */
  fill?: boolean;
  priority?: boolean;
  /** 以下三个只为兼容旧的 Next.js 写法，不会写进 DOM。 */
  quality?: number | string;
  unoptimized?: boolean;
  placeholder?: "blur" | "empty" | `data:image/${string}`;
  blurDataURL?: string;
}

/** 原生图片封装：Electron 里不再有服务端图片优化，直接加载远程地址。 */
const Image = forwardRef<HTMLImageElement, ImageProps>(function Image(
  {
    src,
    alt,
    fill,
    priority,
    quality: _quality,
    unoptimized: _unoptimized,
    placeholder: _placeholder,
    blurDataURL: _blurDataURL,
    className,
    loading,
    decoding,
    ...rest
  },
  ref,
) {
  return (
    <img
      ref={ref}
      src={typeof src === "string" ? src : src.src}
      alt={alt}
      loading={loading ?? (priority ? "eager" : "lazy")}
      decoding={decoding ?? "async"}
      className={cn(fill && "absolute inset-0 size-full", className)}
      {...rest}
    />
  );
});

export default Image;
