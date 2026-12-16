import type { MusicResourceRef } from "@scopify/music-domain/identity";

/** Share the provider's public page, keeping the native ID intact across platform switches. */
export function getMusicShareUrl({
  provider,
  kind,
  id,
}: MusicResourceRef<"artist" | "mv">): string {
  if (!id.trim() || id === "0") throw new Error("Missing music resource ID");
  const resourceId = encodeURIComponent(id);
  if (provider === "qq") {
    const page = kind === "artist" ? "singer" : "mv";
    return `https://y.qq.com/n/ryqq_v2/${page}/${resourceId}`;
  }
  return `https://music.163.com/${kind}?id=${resourceId}`;
}
