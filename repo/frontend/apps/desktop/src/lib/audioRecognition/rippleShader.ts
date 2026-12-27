import { HISTORY_ROWS } from "@/lib/audioRecognition/audioHistory";

/** 铺满整屏的 3D 波浪置换网格；顶点数量 161 * 97 = 15617，安全落在 Uint16 索引范围内。 */
export const GRID_X = 160;
export const GRID_Y = 96;
export const TOUCH_COUNT = 6;

const HISTORY_SPAN_ROWS = 145.0;

const SHARED_SAMPLING = `
const float TAU = 6.28318530718;
const float ROWS = ${HISTORY_ROWS}.0;
uniform highp sampler2D u_history;
uniform float u_head;
uniform float u_size;

float waveAge(float r) {
  return pow(max(0.0, r), 1.18) * ${HISTORY_SPAN_ROWS.toFixed(1)};
}

vec4 readTrace(float angle, float age) {
  if (u_size < 1.0 || age > u_size) return vec4(0.0);
  float row = u_head - min(u_size - 1.0, age);
  vec4 trace = textureLod(u_history, vec2(angle, (row + 0.5) / ROWS), 0.0);
  trace.r = (trace.r * 255.0 - 128.0) / 127.0;
  return trace * (1.0 - smoothstep(u_size - 1.5, u_size, age));
}
`;

export const WAVE_VERTEX = `#version 300 es
precision highp float;
${SHARED_SAMPLING}

uniform float u_time;
uniform float u_aspect;
uniform float u_energy;
uniform float u_scan;
uniform vec3 u_touch[${TOUCH_COUNT}];

out vec3 v_surface;
out vec4 v_trace;
out float v_touch;
out float v_r;

void main() {
  int stride = ${GRID_X + 1};
  float col = float(gl_VertexID % stride) / ${GRID_X}.0;
  float row = float(gl_VertexID / stride) / ${GRID_Y}.0;
  // 网格略微超出视口边缘，避免波峰上下位移时露出画布边界。
  vec2 ndc = (vec2(col, row) * 2.0 - 1.0) * 1.24;
  vec2 p = vec2(ndc.x * u_aspect, ndc.y);
  float maxRadius = max(1.0, length(vec2(u_aspect, 1.0)));
  float dist = length(p);
  float r = dist / maxRadius;
  float theta = atan(p.x, p.y);
  float angle = fract(theta / TAU + 1.0);

  // 即使尚未说话，整片液面也有柔和呼吸的海浪起伏。
  float swellA = sin(p.x * 2.3 + u_time * 0.85) * cos(p.y * 1.9 - u_time * 0.62);
  float swellB = sin(dist * 7.5 - u_time * 1.38 + sin(theta * 2.0) * 0.45);
  float ambient = (swellA * 0.024 + swellB * 0.018) * (0.75 + u_energy * 0.9);

  // 从中央向外扩散的真实声音波浪：直接使用 GPU 环状历史缓冲中的波形、频谱与包络。
  float age = waveAge(r);
  float spread = max(1.0, (waveAge(r + 0.018) - age) * 0.72);
  vec4 current = readTrace(angle, age);
  vec4 before = readTrace(angle, max(0.0, age - spread));
  vec4 after = readTrace(angle, age + spread);
  vec4 trace = current * 0.5 + (before + after) * 0.25;
  trace.b = max(current.b, max(before.b, after.b));

  float radialAtten = 1.0 - smoothstep(0.08, 1.08, r) * 0.45;
  float carrier = sin(dist * 19.0 - u_time * 3.8 + trace.r * 2.8);
  float harmonic = cos(theta * 4.0 + dist * 11.0 - u_time * 2.1) * trace.a;
  float audioWave = (trace.b * 0.145 * (0.62 + 0.38 * carrier)
    + trace.a * 0.085
    + trace.r * 0.048
    + trace.g * 0.042
    + harmonic * 0.032) * radialAtten;

  // 识别中叠加一道从中心向四周荡开的扫描脉冲。
  float scanWave = 0.0;
  if (u_scan >= 0.0) {
    float scanDist = u_scan * maxRadius * 1.08;
    float dScan = dist - scanDist;
    scanWave = exp(-dScan * dScan / 0.022) * cos(dScan * 24.0) * (1.0 - u_scan) * 0.09;
  }

  // 全屏轻触水花：在点击坐标处激起向外传播的物理波列。
  float pulse = 0.0;
  for (int i = 0; i < ${TOUCH_COUNT}; i++) {
    vec3 tap = u_touch[i];
    if (tap.z <= 0.0 || tap.z >= 1.0) continue;
    float dTap = length(p - tap.xy) - tap.z * maxRadius * 1.15;
    float width = 0.075 + tap.z * 0.11;
    float env = exp(-dTap * dTap / (width * width)) * (1.0 - tap.z);
    pulse += env * cos(dTap * 34.0);
  }

  float height = ambient + audioWave + scanWave + pulse * 0.11;
  v_surface = vec3(p, height);
  v_trace = trace;
  v_touch = pulse;
  v_r = r;

  gl_Position = vec4(ndc.x, ndc.y + height * 0.42, -height * 0.42, 1.0 - height * 0.16);
}
`;

export const WAVE_FRAGMENT = `#version 300 es
precision highp float;
${SHARED_SAMPLING}

uniform vec2 u_resolution;
uniform float u_time;
uniform float u_aspect;
uniform float u_energy;
uniform float u_scan;

in vec3 v_surface;
in vec4 v_trace;
in float v_touch;
in float v_r;

out vec4 color;

float stroke(float distToLine, float width) {
  float px = max(fwidth(distToLine), 0.00001);
  return 1.0 - smoothstep(max(0.0, width - 0.55), width + 0.55, abs(distToLine) / px);
}

float contourLine(float field, float width) {
  float d = abs(fract(field + 0.5) - 0.5);
  float px = max(fwidth(field), 0.0001);
  return (1.0 - smoothstep(0.0, width + 0.6, d / px)) * (1.0 - smoothstep(0.32, 0.78, px));
}

void main() {
  vec2 p = v_surface.xy;
  float dist = length(p);
  float theta = atan(p.x, p.y);
  float angle = fract(theta / TAU + 1.0);

  vec3 normal = normalize(cross(dFdx(v_surface), dFdy(v_surface)));
  vec3 viewDir = normalize(vec3(-p * 0.25, 1.0));
  vec3 keyLight = normalize(vec3(-0.38, 0.62, 0.78));
  vec3 rimLight = normalize(vec3(0.55, -0.45, 0.62));

  float lambert = clamp(dot(normal, keyLight), 0.0, 1.0);
  float spec = pow(max(0.0, dot(normal, normalize(keyLight + viewDir))), 34.0);
  float rimSpec = pow(max(0.0, dot(normal, normalize(rimLight + viewDir))), 18.0);
  float fresnel = pow(1.0 - max(0.0, dot(normal, viewDir)), 2.6);

  // 深海曜石绿至青碧荧光液态色调，起伏越大、声音越强，波峰越透亮。
  vec3 abyss = vec3(0.012, 0.036, 0.048);
  vec3 deepTeal = vec3(0.028, 0.132, 0.148);
  vec3 emerald = vec3(0.095, 0.690, 0.545);
  vec3 aqua = vec3(0.420, 0.945, 0.855);
  vec3 crestWhite = vec3(0.92, 0.99, 0.97);

  float energy = clamp(v_trace.b * 0.95 + v_trace.a * 0.4 + u_energy * 0.35, 0.0, 1.0);
  float heightNorm = smoothstep(-0.06, 0.14, v_surface.z);

  vec3 col = mix(abyss, deepTeal, clamp(0.25 + 0.58 * heightNorm + (1.0 - v_r) * 0.38, 0.0, 1.0));
  col += mix(emerald, aqua, 0.35 + heightNorm * 0.45) * (lambert * (0.09 + 0.24 * energy) + fresnel * (0.14 + 0.22 * energy));
  col += emerald * rimSpec * (0.18 + 0.42 * energy);
  col += crestWhite * spec * (0.34 + 0.58 * energy);

  // 2D 精密液态等高线与径向扩散细丝，跟随真实波高和音频时间流动。
  float flowField = dist * 7.2 - u_time * 0.45 - v_surface.z * 9.5;
  float lineA = contourLine(flowField, 0.58);
  vec4 detail = readTrace(angle, waveAge(v_r));
  float lineB = contourLine(flowField * 2.0 + detail.r * 0.26 + detail.g * 0.32, 0.25);

  vec3 filamentColor = mix(emerald, aqua, smoothstep(0.15, 0.85, heightNorm + detail.a * 0.35));
  col += filamentColor * lineA * (0.08 + 0.30 * energy + 0.12 * heightNorm);
  col += aqua * lineB * (0.025 + 0.14 * energy + 0.08 * detail.a);

  // 点击波纹高亮。
  float touchGlow = clamp(v_touch, 0.0, 1.0);
  col += mix(aqua, crestWhite, 0.45) * touchGlow * (0.28 + 0.45 * lineA);

  // 屏幕空间中央实时声纹环：始终贴合中心麦克风位置。
  vec2 screen = gl_FragCoord.xy / max(vec2(1.0), u_resolution);
  vec2 sp = vec2((screen.x * 2.0 - 1.0) * u_aspect, screen.y * 2.0 - 1.0);
  float sDist = length(sp);
  float sAngle = fract(atan(sp.x, sp.y) / TAU + 1.0);
  vec4 live = readTrace(sAngle, 0.0);
  float coreRing = stroke(sDist - (0.19 + live.r * 0.032 + u_energy * 0.015), 0.9);
  col = mix(col, aqua, coreRing * (0.28 + 0.62 * max(live.b, u_energy)));

  // 匹配阶段的径向扫描光带。
  if (u_scan >= 0.0) {
    float scanDist = u_scan * max(1.0, length(vec2(u_aspect, 1.0))) * 1.08;
    float dScan = abs(sDist - scanDist);
    float band = exp(-dScan * dScan / 0.008) * (1.0 - u_scan);
    col += mix(aqua, crestWhite, 0.5) * band * 0.42;
  }

  // 轻柔边缘暗角与微噪点，防止深色渐变断层。
  col *= 1.0 - smoothstep(0.65, 1.38, v_r) * 0.48;
  float grain = fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(0.06711, 0.00583))));
  col += (grain - 0.5) * 0.016;
  col = col / (1.0 + col * 0.25);

  color = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`;
