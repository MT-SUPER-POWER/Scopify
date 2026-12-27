import { MAX_STROKES, WAVE } from "@/lib/audioRecognition/rippleDynamics";
import { FOAM_CELLS, FOAM_DISTANCE_SCALE, SEA_COLORS } from "@/lib/audioRecognition/rippleFoam";
import { PROFILE_SIZE, REVEAL_INSET } from "@/lib/audioRecognition/rippleReveal";

/** 三个顶点由编号生成，全屏绘制无需顶点缓冲。 */
export const FULLSCREEN_VERTEX = `#version 300 es
precision highp float;
out vec2 v_uv;

void main() {
  vec2 pos = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0);
  v_uv = pos * 0.5 + 0.5;
  gl_Position = vec4(pos, 0.0, 1.0);
}
`;

const FRAGMENT = `#version 300 es
precision highp float;
precision highp sampler2D;

in vec2 v_uv;
uniform sampler2D u_field;
uniform sampler2D u_layer;
uniform float u_time;
out vec4 color;

vec2 seaScale(float depth) {
  return depth * vec2(1.0, ${WAVE.aspect} * (0.5 + 0.5 * depth));
}
`;

/** 第一遍：RG 存高度和速度，BA 存换算到海平面的负梯度。 */
export const SIMULATION_PASS_FRAGMENT = `${FRAGMENT}
uniform int u_count;
uniform vec4 u_paths[${MAX_STROKES}];
uniform vec2 u_weights[${MAX_STROKES}];

void main() {
  vec2 c = texture(u_field, v_uv).rg;
  vec2 l = textureOffset(u_field, v_uv, ivec2(-1, 0)).rg;
  vec2 r = textureOffset(u_field, v_uv, ivec2( 1, 0)).rg;
  vec2 b = textureOffset(u_field, v_uv, ivec2( 0,-1)).rg;
  vec2 t = textureOffset(u_field, v_uv, ivec2( 0, 1)).rg;
  float corners = textureOffset(u_field, v_uv, ivec2(-1,-1)).r
                + textureOffset(u_field, v_uv, ivec2(-1, 1)).r
                + textureOffset(u_field, v_uv, ivec2( 1,-1)).r
                + textureOffset(u_field, v_uv, ivec2( 1, 1)).r;

  vec2 pos = gl_FragCoord.xy;
  vec2 size = vec2(textureSize(u_field, 0));
  vec2 scale = seaScale(1.0 - ${WAVE.perspective} * (pos.y / size.y - 0.5));
  // 两股缓慢交错的流速只改变传播，不挪动落点。
  vec2 p = (pos - 0.5 * size) / size.y;
  float drift = 0.034 * sin(26.0 * p.x + 43.0 * p.y - 0.44 * u_time)
              + 0.021 * cos(39.0 * p.x - 34.0 * p.y + 0.61 * u_time);
  vec2 speed = ${WAVE.speed} * scale * (1.0 + drift);
  // 纵向二阶差分按 1:2:1 横向加权，保留九点模板对斜向波的稳定性。
  vec2 dx = l + r - 2.0 * c;
  vec2 dy = b + t - 2.0 * c;
  float lapY = 0.5 * dy.x + 0.25 * (corners - 2.0 * (l.x + r.x));
  float velocity = c.y + dot(speed * speed, vec2(dx.x, lapY))
                 + ${WAVE.viscosityX} * dx.y + ${WAVE.viscosityY} * dy.y;
  vec2 edge = min(pos, size - pos);
  // 单向出射条件沿各自的边界法向取波速。
  float border = min(edge.x, edge.y);
  if (border < 1.0) {
    velocity = edge.x < edge.y ? speed.x * dx.x : speed.y * dy.x;
  }
  float interior = smoothstep(0.0, 14.0, border);
  velocity *= mix(${WAVE.edgeDamping}, ${WAVE.damping}, interior);
  float height = (c.x + velocity) * mix(0.998, 0.9996, interior);

  // 只变换相对位移。任意纵深的触点和拖迹中心仍落在指针上。
  for (int i = 0; i < u_count; ++i) {
    vec2 offset = (pos - u_paths[i].xy) / scale;
    vec2 line = (u_paths[i].zw - u_paths[i].xy) / scale;
    float radius = u_weights[i].x;
    if (any(greaterThan(abs(offset - 0.5 * line), 0.5 * abs(line) + 2.0 * radius))) continue;
    float len = length(line);
    float impulse;
    if (len == 0.0) {
      float q = 4.0 * dot(offset, offset) / (radius * radius);
      impulse = (1.0 - q) * exp(-q);
    } else {
      // 相邻线段共用互补的渐变端点，划过同一点不会重复拍水。
      vec2 axis = line / len;
      float along = dot(offset, axis);
      float across = dot(offset, vec2(-axis.y, axis.x)) / radius;
      float span = radius * 0.62;
      float weight = smoothstep(-span, span, along) - smoothstep(-span, span, along - len);
      float q = 3.0 * across * across;
      impulse = (1.0 - 2.0 * q) * exp(-q) * weight;
    }
    impulse *= u_weights[i].y;
    height += ${WAVE.heightImpulse} * impulse;
    velocity += ${WAVE.velocityImpulse} * impulse;
  }
  vec2 normal = 0.5 * scale * vec2(l.x - r.x, b.x - t.x);
  color = vec4(height, velocity, normal);
}
`;

const SEA = Object.entries(SEA_COLORS)
  .map(([name, rgb]) => `const vec3 ${name} = vec3(${rgb.join(", ")}) / 255.0;`)
  .join("\n");

/** 第二遍：波场只推动泡沫网并翻出白浪，海水本身的色阶由涌浪决定。 */
export const WATER_PASS_FRAGMENT = `${FRAGMENT}${SEA}
float foamDistance(vec2 point) {
  float value = texture(u_layer, point / ${FOAM_CELLS}.0).r;
  return (value * 255.0 - 128.0) / ${FOAM_DISTANCE_SCALE}.0;
}

void main() {
  vec2 size = vec2(textureSize(u_field, 0));
  vec2 p = (gl_FragCoord.xy - 0.5 * size) / size.y;
  vec4 field = texture(u_field, v_uv);
  // 法线来自上一个物理步。扣除速度让波高与法线同步，避免波峰和网眼错帧。
  float height = field.r - field.g;
  vec2 n = field.ba;
  float slope = length(n);
  float t = u_time;
  float depth = 1.0 - ${WAVE.perspective} * p.y;
  vec2 flow = vec2(
    0.028 * sin(11.0 * p.y + 4.0 * p.x - 0.62 * t) + 0.015 * cos(13.0 * p.x - 8.0 * p.y + 0.44 * t),
    0.013 * sin(15.0 * p.x + 7.0 * p.y + 0.56 * t) + 0.012 * cos(8.0 * p.x - 11.0 * p.y - 0.39 * t)
  );
  vec2 q = (p + 0.88 * flow) / depth;
  vec2 curl = vec2(
    0.014 * sin(38.0 * q.y + 9.0 * q.x + 0.73 * t) + 0.007 * cos(23.0 * q.x - 41.0 * q.y - 0.52 * t),
    0.006 * sin(31.0 * q.x - 23.0 * q.y - 0.67 * t) + 0.004 * cos(45.0 * q.x + 37.0 * q.y + 0.74 * t)
  );
  float swell = sin(q.y * 21.0 + q.x * 3.0 - 0.44 * t)
              + 0.74 * cos(q.x * 10.0 - q.y * 29.0 + 0.61 * t)
              + 0.47 * sin(q.y * 32.0 + q.x * 19.0 + 0.32 * t);

  vec3 sea = swell > 0.0 ? AZURE : OCEAN;
  if (swell < -1.43) sea = SHADOW;
  if (swell > 1.65) sea = SKY;

  // 微弱余波停止推网，强波限幅，避免交汇处被拉成透镜。
  float lift = smoothstep(0.035, 0.22, height + 1.6 * slope);
  vec2 push = n * (0.012 * lift / (0.035 + slope)) * seaScale(depth) / depth;
  vec2 scale = vec2(3.7, 8.55);
  vec2 lower = (q + 0.45 * curl - 0.46 * push) * scale * 1.05;
  vec2 upper = (q + curl - push) * scale;
  float echo = foamDistance(lower + vec2(0.11, 0.18) + vec2(-0.032, 0.012) * t);
  float lace = foamDistance(upper + vec2(-0.053, 0.032) * t);
  float width = clamp(300.0 / (size.y * depth * depth), 0.83, 1.64);
  if (echo < 0.038 * width + 0.003 * swell + 0.009 * lift) sea = ECHO;
  bool foam = lace < 0.018 * width + 0.002 * swell + 0.006 * lift;

  // 沿负梯度平移浪尖，起浪瞬间收住偏移。低频起伏让退去的浪峰逐段断开。
  float chop = 0.49 * sin(68.0 * q.x + 78.0 * q.y + 0.83 * t + swell)
             + 0.32 * cos(31.0 * q.x - 89.0 * q.y - 0.52 * t)
             + 0.19 * sin(128.0 * q.x + 64.0 * q.y + 0.41 * t + 1.3 * swell);
  vec2 bend = flow * vec2(42.0, 48.0) + vec2(0.72 * swell + 1.6 * chop, 2.1 * chop + 0.45 * swell);
  float ridge = height + dot(n, bend) * (1.0 - smoothstep(0.40, 1.1, abs(height) + 1.3 * slope));
  float threshold = max(0.063, 0.139 + 0.133 * chop + 0.019 * swell);
  // 同一浪峰的上升侧翻白，回落侧露出冰蓝水脚。
  bool crest = ridge - (1.37 + 1.07 * chop) * slope + 1.45 * field.g > threshold;
  bool wash = ridge - 1.34 * field.g + (0.5 - 0.53 * chop) * slope > 0.85 * threshold;
  if (wash) sea = ECHO;
  if (foam) sea = FOAM;
  if (crest) sea = CREST;
  color = vec4(sea, foam ? 1.0 : (crest ? 0.5 : (wash ? 0.125 : 0.0)));
}
`;

/** 第三遍：浪花至少占 2 × 2 格，漂沫优先，避免碎浪退成单格闪点。 */
export const COMPOSITE_PASS_FRAGMENT = `${FRAGMENT}${SEA}
uniform vec2 u_wavefront;
uniform sampler2D u_profile;

void main() {
  vec2 uv = v_uv;
  vec4 wave = vec4(0.0, 0.0, 0.0, 1.0);
  if (u_wavefront.x > 0.0) {
    float d = texture(u_field, vec2(uv.x, 1.0 - uv.y)).r - u_wavefront.x;
    int index = int(floor(d / u_wavefront.y)) + ${REVEAL_INSET};
    if (index <= 0) {
      color = vec4(0.0);
      return;
    }
    // 波峰前方的折射只推开水纹，不扭曲下面的真实搜索页。
    if (index < ${PROFILE_SIZE}) {
      wave = texelFetch(u_profile, ivec2(index, 0), 0);
      vec2 size = vec2(textureSize(u_layer, 0));
      vec2 pos = (uv - 0.5) * size;
      vec2 direction = pos / max(1.0, length(pos));
      uv += direction * size.y / size * (wave.r * u_wavefront.y);
    }
  }
  vec4 water = texture(u_layer, uv);
  float neighbor = max(max(textureOffset(u_layer, uv, ivec2(1, 0)).a,
                           textureOffset(u_layer, uv, ivec2(0, -1)).a),
                       textureOffset(u_layer, uv, ivec2(1, -1)).a);
  vec3 sea = water.rgb;
  if (water.a < 0.25 && neighbor > 0.05) sea = ECHO;
  if (water.a < 0.25 && neighbor > 0.25) sea = RIM;
  if (water.a < 0.25 && neighbor > 0.75) sea = FOAM;
  sea = mix(sea, wave.g > 0.0 ? ECHO : SHADOW, abs(wave.g));
  sea = mix(sea, CREST, wave.b);
  color = vec4(sea * wave.a, wave.a);
}
`;
