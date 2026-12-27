import { createStrokeBuffer } from "@/lib/audioRecognition/rippleDynamics";
import { FOAM_SIZE, getFoamTile } from "@/lib/audioRecognition/rippleFoam";
import { PROFILE_SIZE } from "@/lib/audioRecognition/rippleReveal";
import {
  COMPOSITE_PASS_FRAGMENT,
  FULLSCREEN_VERTEX,
  SIMULATION_PASS_FRAGMENT,
  WATER_PASS_FRAGMENT,
} from "@/lib/audioRecognition/rippleShader";
import type { RippleSurface } from "@/types/audioRecognition/visual";

function compileProgram(gl: WebGL2RenderingContext, fragmentCode: string) {
  const program = gl.createProgram();
  if (!program) throw new Error("着色器程序创建失败");
  const attach = (type: number, code: string) => {
    const shader = gl.createShader(type);
    if (!shader) throw new Error("着色器创建失败");
    try {
      gl.shaderSource(shader, code);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        throw new Error(gl.getShaderInfoLog(shader) ?? "着色器编译失败");
      }
      gl.attachShader(program, shader);
    } finally {
      gl.deleteShader(shader);
    }
  };
  try {
    attach(gl.VERTEX_SHADER, FULLSCREEN_VERTEX);
    attach(gl.FRAGMENT_SHADER, fragmentCode);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      throw new Error(gl.getProgramInfoLog(program) ?? "着色器链接失败");
    }
    return program;
  } catch (error) {
    gl.deleteProgram(program);
    throw error;
  }
}

/** 各遍绘制共用虚拟像素网格，最后只做一次最近邻放大。 */
export function createRippleSurface(canvas: HTMLCanvasElement): RippleSurface {
  const gl = canvas.getContext("webgl2", {
    alpha: true,
    antialias: false,
    depth: false,
    stencil: false,
  });
  if (!gl) throw new Error("浏览器不支持 WebGL2");

  const programs: WebGLProgram[] = [];
  const textures: WebGLTexture[] = [];
  const buffers: WebGLFramebuffer[] = [];
  let width = 0;
  let height = 0;

  const destroy = () => {
    if (gl.isContextLost()) return;
    gl.useProgram(null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    for (const buffer of buffers) gl.deleteFramebuffer(buffer);
    for (const texture of textures) gl.deleteTexture(texture);
    for (const program of programs) gl.deleteProgram(program);
    gl.getExtension("WEBGL_lose_context")?.loseContext();
  };

  const pass = (fragment: string) => {
    const program = compileProgram(gl, fragment);
    programs.push(program);
    gl.useProgram(program);
    const uniform = (name: string) => gl.getUniformLocation(program, name);
    gl.uniform1i(uniform("u_field"), 0);
    gl.uniform1i(uniform("u_layer"), 1);
    return { program, uniform, time: uniform("u_time") };
  };

  const createTexture = () => {
    const texture = gl.createTexture();
    if (!texture) throw new Error("水面纹理创建失败");
    textures.push(texture);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    return texture;
  };

  const target = (floating: boolean) => {
    const texture = createTexture();
    const buffer = gl.createFramebuffer();
    if (!buffer) throw new Error("水面帧缓冲创建失败");
    buffers.push(buffer);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const allocate = () => {
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        floating ? gl.RGBA16F : gl.RGBA8,
        width,
        height,
        0,
        gl.RGBA,
        floating ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE,
        null,
      );
      gl.bindFramebuffer(gl.FRAMEBUFFER, buffer);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
        throw new Error("水面帧缓冲不完整");
      }
      gl.clear(gl.COLOR_BUFFER_BIT);
    };
    return { buffer, texture, allocate };
  };

  try {
    if (
      !gl.getExtension("EXT_color_buffer_float") &&
      !gl.getExtension("EXT_color_buffer_half_float")
    ) {
      throw new Error("设备不支持浮点帧缓冲");
    }
    gl.disable(gl.DITHER);
    const simulate = pass(SIMULATION_PASS_FRAGMENT);
    const water = pass(WATER_PASS_FRAGMENT);
    const composite = pass(COMPOSITE_PASS_FRAGMENT);
    const wavefront = composite.uniform("u_wavefront");
    const profileSampler = composite.uniform("u_profile");
    let front: WebGLTexture | undefined;
    let profile: WebGLTexture | undefined;
    let uploaded: Float32Array | undefined;
    const count = simulate.uniform("u_count");
    const paths = simulate.uniform("u_paths[0]");
    const weights = simulate.uniform("u_weights[0]");
    const input = createStrokeBuffer();
    let current = target(true);
    let next = target(true);
    const surface = target(false);
    const output = target(false);

    // 只对循环距离场插值，让窄边连续移动。色阶判定和最终放大仍在虚拟像素上进行。
    const foam = createTexture();
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.R8,
      FOAM_SIZE,
      FOAM_SIZE,
      0,
      gl.RED,
      gl.UNSIGNED_BYTE,
      getFoamTile(),
    );

    const render = (
      stage: ReturnType<typeof pass>,
      buffer: WebGLFramebuffer,
      time: number,
      layer: WebGLTexture | null = null,
      field = current.texture,
    ) => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, buffer);
      gl.useProgram(stage.program);
      gl.uniform1f(stage.time, time);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, field);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, layer);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };

    return {
      resize(w, h) {
        if (width === w && height === h) return;
        width = w;
        height = h;
        gl.viewport(0, 0, width, height);
        for (const layer of [current, next, surface, output]) layer.allocate();
      },
      clear() {
        gl.bindFramebuffer(gl.FRAMEBUFFER, current.buffer);
        gl.clear(gl.COLOR_BUFFER_BIT);
      },
      draw(time, steps, strokes, reveal) {
        for (let step = 0; step < steps; step++) {
          if (strokes.length) {
            const n = input.prepare(strokes, step, steps, width, height);
            gl.useProgram(simulate.program);
            gl.uniform1i(count, n);
            if (n) {
              gl.uniform4fv(paths, input.paths, 0, n * 4);
              gl.uniform2fv(weights, input.weights, 0, n * 2);
            }
          }
          render(simulate, next.buffer, time);
          [current, next] = [next, current];
        }
        if (strokes.length) gl.uniform1i(count, 0);

        render(water, surface.buffer, time, foam);
        // 合成阶段不再读取物理场，复用它的纹理单元。常态下不创建转场纹理。
        if (reveal) {
          gl.useProgram(composite.program);
          if (uploaded !== reveal.distance) {
            gl.activeTexture(gl.TEXTURE0);
            front ??= createTexture();
            gl.bindTexture(gl.TEXTURE_2D, front);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
            gl.texImage2D(
              gl.TEXTURE_2D,
              0,
              gl.R32F,
              width,
              height,
              0,
              gl.RED,
              gl.FLOAT,
              reveal.distance,
            );
            if (!profile) {
              gl.activeTexture(gl.TEXTURE2);
              profile = createTexture();
              gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
              gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
              gl.texImage2D(
                gl.TEXTURE_2D,
                0,
                gl.RGBA32F,
                PROFILE_SIZE,
                1,
                0,
                gl.RGBA,
                gl.FLOAT,
                reveal.profile,
              );
              gl.uniform1i(profileSampler, 2);
            }
            uploaded = reveal.distance;
          }
          gl.uniform2f(wavefront, reveal.radius, reveal.spread);
        }
        render(composite, output.buffer, time, surface.texture, front);
        gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null);
        gl.blitFramebuffer(
          0,
          0,
          width,
          height,
          0,
          0,
          gl.drawingBufferWidth,
          gl.drawingBufferHeight,
          gl.COLOR_BUFFER_BIT,
          gl.NEAREST,
        );
      },
      destroy,
    };
  } catch (error) {
    destroy();
    throw error;
  }
}
