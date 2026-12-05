import type { Filter } from "pixi.js";
import { parseColorChannels } from "@/components/lyrics/folia/src/components/visualizer/colorMix";
import { PIXI_FILTER_VERTEX as vertex } from "@/components/lyrics/folia/src/components/visualizer/pixiFilterVertex";

type PixiModule = typeof import("pixi.js");

const fragmentHead = `
in vec2 vTextureCoord;
out vec4 finalColor;

uniform sampler2D uTexture;
uniform highp vec4 uInputSize;
uniform highp vec4 uOutputFrame;
uniform vec3 uInkColor;
uniform vec3 uPaperColor;
uniform float uInkLuminance;
uniform float uPaperLuminance;
uniform float uBias;
uniform vec3 uTintA;
uniform vec3 uTintB;
uniform vec3 uTintC;
uniform vec3 uTintD;
uniform float uTintAmount;
uniform float uPreserveColor;
uniform mat3 uTintMatrix;
uniform float uAnchoredTint;

vec3 sampleTint(float position) {
    float scaled = clamp(position, 0.0, 1.0) * 3.0;
    if (scaled < 1.0) return mix(uTintA, uTintB, scaled);
    if (scaled < 2.0) return mix(uTintB, uTintC, scaled - 1.0);
    return mix(uTintC, uTintD, scaled - 2.0);
}

float tintPosition(vec2 uv) {
    if (uAnchoredTint > 0.5) return (uTintMatrix * vec3(uv, 1.0)).x;
    return clamp(uv.x * uInputSize.x / max(uOutputFrame.z, 1.0), 0.0, 1.0);
}
`;

const inversionFragment = `${fragmentHead}
uniform sampler2D uBackTexture;

float backLuminance(vec2 uv) {
    vec4 back = texture(uBackTexture, uv);
    vec3 straight = back.rgb / max(back.a, 1e-4);
    float lum = dot(straight, vec3(0.2126, 0.7152, 0.0722));
    return mix(uPaperLuminance, lum, clamp(back.a * 3.0, 0.0, 1.0));
}

void main(void) {
    vec4 front = texture(uTexture, vTextureCoord);
    vec2 texel = uInputSize.zw * 1.5;
    float lum = backLuminance(vTextureCoord) * 0.4
        + (backLuminance(vTextureCoord + texel)
            + backLuminance(vTextureCoord - texel)
            + backLuminance(vTextureCoord + vec2(texel.x, -texel.y))
            + backLuminance(vTextureCoord + vec2(-texel.x, texel.y))) * 0.15;

    float distanceToPaper = abs(lum - uPaperLuminance);
    float distanceToInk = abs(lum - uInkLuminance);
    vec3 tone = mix(uInkColor, uPaperColor, step(distanceToInk + uBias, distanceToPaper));

    if (uTintAmount > 0.0) {
        vec3 tint = sampleTint(tintPosition(vTextureCoord));
        float tintLuminance = max(dot(tint, vec3(0.2126, 0.7152, 0.0722)), 1e-3);
        float toneLuminance = dot(tone, vec3(0.2126, 0.7152, 0.0722));
        vec3 matched = clamp(tint * (toneLuminance / tintLuminance), 0.0, 1.0);
        tone = mix(tone, matched, uTintAmount);
    }
    vec3 source = front.rgb / max(front.a, 1e-4);
    tone = mix(tone, source, uPreserveColor);
    finalColor = vec4(tone * front.a, front.a);
}
`;

const tintOnlyFragment = `${fragmentHead}
void main(void) {
    vec4 front = texture(uTexture, vTextureCoord);
    vec3 tone = uTintAmount > 0.0 ? sampleTint(tintPosition(vTextureCoord)) : uInkColor;
    vec3 source = front.rgb / max(front.a, 1e-4);
    tone = mix(tone, source, uPreserveColor);
    finalColor = vec4(tone * front.a, front.a);
}
`;

const REC709 = { r: 0.2126, g: 0.7152, b: 0.0722 };

const toNormalizedRgb = (color: string, fallback: [number, number, number]) => {
  const channels = parseColorChannels(color);
  if (!channels) return fallback;
  return [channels.r / 255, channels.g / 255, channels.b / 255] as [number, number, number];
};

const luminanceOf = (rgb: [number, number, number]) =>
  rgb[0] * REC709.r + rgb[1] * REC709.g + rgb[2] * REC709.b;

export interface WenflashDifferenceOptions {
  ink: string;
  paper: string;
  threshold?: number;
  tint?: string[] | null;
  tintAnchor?: import("pixi.js").Sprite;
  preserveColor?: boolean;
  inversion?: boolean;
}

export const createWenflashDifferenceFilter = (
  pixi: PixiModule,
  options: WenflashDifferenceOptions,
): Filter => {
  const ink = toNormalizedRgb(options.ink, [1, 1, 1]);
  const paper = toNormalizedRgb(options.paper, [0, 0, 0]);
  const tint = options.tint && options.tint.length >= 2 ? options.tint : null;
  const stops = Array.from({ length: 4 }, (_, index) =>
    tint ? toNormalizedRgb(tint[Math.min(index, tint.length - 1)]!, ink) : ink,
  );
  const uniforms = new pixi.UniformGroup({
    uTintMatrix: { value: new pixi.Matrix(), type: "mat3x3<f32>" },
    uAnchoredTint: { value: options.tintAnchor ? 1 : 0, type: "f32" },
    uInkColor: { value: new Float32Array(ink), type: "vec3<f32>" },
    uTintA: { value: new Float32Array(stops[0]!), type: "vec3<f32>" },
    uTintB: { value: new Float32Array(stops[1]!), type: "vec3<f32>" },
    uTintC: { value: new Float32Array(stops[2]!), type: "vec3<f32>" },
    uTintD: { value: new Float32Array(stops[3]!), type: "vec3<f32>" },
    uTintAmount: { value: tint ? 1 : 0, type: "f32" },
    uPreserveColor: { value: options.preserveColor ? 1 : 0, type: "f32" },
    uPaperColor: { value: new Float32Array(paper), type: "vec3<f32>" },
    uInkLuminance: { value: luminanceOf(ink), type: "f32" },
    uPaperLuminance: { value: luminanceOf(paper), type: "f32" },
    uBias: { value: (options.threshold ?? 0.5) - 0.5, type: "f32" },
  });
  const inversion = options.inversion ?? true;
  const filter = new pixi.Filter({
    glProgram: pixi.GlProgram.from({
      vertex,
      fragment: inversion ? inversionFragment : tintOnlyFragment,
      name: inversion ? "wenflash-difference-inversion" : "wenflash-text-tint",
    }),
    blendRequired: inversion,
    resources: inversion
      ? { differenceUniforms: uniforms, uBackTexture: pixi.Texture.EMPTY }
      : { differenceUniforms: uniforms },
    padding: 0,
    resolution: "inherit",
  });
  const anchor = options.tintAnchor;
  if (anchor) {
    const apply = filter.apply.bind(filter);
    filter.apply = (manager, input, output, clearMode) => {
      manager.calculateSpriteMatrix(uniforms.uniforms.uTintMatrix, anchor);
      apply(manager, input, output, clearMode);
    };
  }
  return filter;
};
