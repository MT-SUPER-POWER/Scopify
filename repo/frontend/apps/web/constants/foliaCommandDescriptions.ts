import type { LyricVisualizerMode } from "@/types/lyrics/model";

export const FOLIA_VISUALIZER_DESCRIPTIONS: Record<LyricVisualizerMode, string> = {
  archive: "档案与磁带风格的歌词排版",
  classic: "单行大字与逐字动态排版",
  cadenza: "歌词随节奏展开的动态演出",
  partita: "歌词错落排布，逐段展开",
  fume: "层叠歌词与空间镜头移动",
  tilt: "倾斜构图与动态歌词排版",
  claddagh: "围绕歌词构建的环形演出",
  monet: "封面、立绘与歌词的组合画面",
  pendolo: "摆动节奏与动态歌词",
  huayu: "聊天记录与逐字跟唱气泡，支持待播列表与实时互动输入",
  diorama: "场景式空间歌词演出",
  sonnet: "多层色彩与歌词视觉效果",
  still: "静态歌词排版",
  tempera: "色块与细密网点叠组，歌词压过颜色时翻出反色",
  hanabi: "歌词跳上色块，烟花随字绽放，整个画面一镜接一镜向上升",
  machi: "微缩街景里的招牌与 LED 屏上点亮歌词",
  nebbia: "雨夜公交车窗，在起雾的玻璃上一笔一划写歌词",
  prisma: "每句歌词碎成粒子随气流飞散，又在唱到时聚成下一句",
  room: "纵深空间与隧道地毯，歌词词云随镜头推进掠过",
  poem: "绸光流动背景与轻弧线长镜头，连续交接每句诗行",
};
