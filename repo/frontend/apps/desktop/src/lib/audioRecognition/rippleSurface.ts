import {
  HISTORY_COLUMNS,
  HISTORY_ROWS,
  ROW_BYTES,
  type AudioHistory,
} from "@/lib/audioRecognition/audioHistory";
import { GRID_X, GRID_Y, WAVE_FRAGMENT, WAVE_VERTEX } from "@/lib/audioRecognition/rippleShader";
import type { RippleSurface } from "@/types/audioRecognition/visual";

/** 一条带重启标记的三角带铺满全屏网格。顶点直接用 gl_VertexID 计算 NDC 位置。 */
function makeGridIndices() {
  const stride = GRID_X + 1;
  const indices = new Uint16Array(GRID_Y * (2 * stride + 1));
  let index = 0;
  for (let row = 0; row < GRID_Y; row++) {
    for (let col = 0; col <= GRID_X; col++) {
      const top = row * stride + col;
      indices[index++] = top;
      indices[index++] = top + stride;
    }
    indices[index++] = 0xffff;
  }
  return indices;
}

function attachShader(
  gl: WebGL2RenderingContext,
  program: WebGLProgram,
  type: number,
  code: string,
) {
  const shader = gl.createShader(type);
  if (!shader) throw new Error("波浪着色器创建失败");
  try {
    gl.shaderSource(shader, code);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      throw new Error(gl.getShaderInfoLog(shader) ?? "波浪着色器编译失败");
    }
    gl.attachShader(program, shader);
  } finally {
    gl.deleteShader(shader);
  }
}

export function createRippleSurface(
  canvas: HTMLCanvasElement,
  history: AudioHistory,
): RippleSurface {
  const gl = canvas.getContext("webgl2", {
    alpha: false,
    antialias: false,
    depth: true,
    powerPreference: "high-performance",
  });
  if (!gl) throw new Error("WebGL2 不可用");
  const program = gl.createProgram();
  const buffer = gl.createBuffer();
  const texture = gl.createTexture();
  const destroy = () => {
    if (gl.isContextLost()) return;
    gl.useProgram(null);
    gl.deleteTexture(texture);
    gl.deleteBuffer(buffer);
    gl.deleteProgram(program);
    gl.getExtension("WEBGL_lose_context")?.loseContext();
  };

  try {
    if (!program || !buffer || !texture) throw new Error("波浪显存分配失败");
    attachShader(gl, program, gl.VERTEX_SHADER, WAVE_VERTEX);
    attachShader(gl, program, gl.FRAGMENT_SHADER, WAVE_FRAGMENT);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      throw new Error(gl.getProgramInfoLog(program) ?? "波浪着色器链接失败");
    }
    gl.useProgram(program);
    const indices = makeGridIndices();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
    gl.enable(gl.DEPTH_TEST);
    gl.clearColor(0.012, 0.036, 0.048, 1);

    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, HISTORY_COLUMNS, HISTORY_ROWS);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
    gl.uniform1i(gl.getUniformLocation(program, "u_history"), 0);

    const headLocation = gl.getUniformLocation(program, "u_head");
    const sizeLocation = gl.getUniformLocation(program, "u_size");
    const timeLocation = gl.getUniformLocation(program, "u_time");
    const aspectLocation = gl.getUniformLocation(program, "u_aspect");
    const resolutionLocation = gl.getUniformLocation(program, "u_resolution");
    const energyLocation = gl.getUniformLocation(program, "u_energy");
    const scanLocation = gl.getUniformLocation(program, "u_scan");
    const touchLocation = gl.getUniformLocation(program, "u_touch[0]");

    let uploaded = 0;
    let generation = history.generation;

    return {
      draw(head, scan, timeSec, energy, touches) {
        if (generation !== history.generation) {
          uploaded = 0;
          generation = history.generation;
        }
        uploaded = Math.max(uploaded, history.written - HISTORY_ROWS);
        while (uploaded < history.written) {
          const row = uploaded % HISTORY_ROWS;
          const rows = Math.min(HISTORY_ROWS - row, history.written - uploaded);
          gl.texSubImage2D(
            gl.TEXTURE_2D,
            0,
            0,
            row,
            HISTORY_COLUMNS,
            rows,
            gl.RGBA,
            gl.UNSIGNED_BYTE,
            history.data,
            row * ROW_BYTES,
          );
          uploaded += rows;
        }

        const width = Math.max(1, canvas.width);
        const height = Math.max(1, canvas.height);
        gl.viewport(0, 0, width, height);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        gl.uniform1f(headLocation, head);
        gl.uniform1f(sizeLocation, Math.min(head + 1, HISTORY_ROWS));
        gl.uniform1f(timeLocation, timeSec);
        gl.uniform1f(aspectLocation, width / height);
        gl.uniform2f(resolutionLocation, width, height);
        gl.uniform1f(energyLocation, energy);
        gl.uniform1f(scanLocation, scan);
        gl.uniform3fv(touchLocation, touches);
        gl.drawElements(gl.TRIANGLE_STRIP, indices.length, gl.UNSIGNED_SHORT, 0);
      },
      destroy,
    };
  } catch (error) {
    destroy();
    throw error;
  }
}
