const VERTEX_SHADER_SOURCE = `
attribute vec2 a_position;
varying vec2 v_uv;

void main() {
  v_uv = vec2(
    a_position.x * 0.5 + 0.5,
    1.0 - (a_position.y * 0.5 + 0.5)
  );
  gl_Position = vec4(a_position, 0.0, 1.0);
}
`

const FRAGMENT_SHADER_SOURCE = `
precision mediump float;

varying vec2 v_uv;

uniform sampler2D u_scene;
uniform sampler2D u_light;
uniform vec2 u_render_size;
uniform float u_hurt_amount;
uniform float u_bonus_amount;
uniform float u_noise_boost;
uniform float u_noise_seed;
uniform float u_scene_dim;
uniform float u_static_amount;

float hash12(vec2 point) {
  vec3 point3 = fract(vec3(point.xyx) * 0.1031);
  point3 += dot(point3, point3.yzx + 33.33);
  return fract((point3.x + point3.y) * point3.z);
}

void main() {
  vec3 scene = texture2D(u_scene, v_uv).rgb;
  float light = texture2D(u_light, v_uv).r;
  vec2 pixel = floor(v_uv * u_render_size);
  vec2 noise_seed = vec2(
    sin(u_noise_seed * 0.73) * 91.7,
    cos(u_noise_seed * 1.13) * 53.1
  );
  float noise = hash12(pixel + noise_seed) *
    hash12(pixel.yx + noise_seed * 0.73 + 19.19) * u_noise_boost;
  float static_noise = mix(
    0.0,
    0.72,
    step(
      0.68,
      hash12(pixel + vec2(
        sin(u_noise_seed * 1.91) * 113.0,
        cos(u_noise_seed * 1.57) * 127.0
      ))
    )
  );
  vec3 lit_scene = (scene * light + vec3(noise)) * u_scene_dim;
  vec3 color = mix(lit_scene, vec3(static_noise), u_static_amount);

  color.r = mix(color.r, 1.0, u_hurt_amount);
  color.g = mix(color.g, 1.0, u_bonus_amount);

  gl_FragColor = vec4(clamp(color, 0.0, 1.0), 1.0);
}
`

const createShader = (gl, type, source) => {
  const shader = gl.createShader(type)
  if (!shader) {
    return null
  }

  gl.shaderSource(shader, source)
  gl.compileShader(shader)

  if (gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    return shader
  }

  gl.deleteShader(shader)
  return null
}

const createProgram = (gl) => {
  const vertexShader = createShader(
    gl,
    gl.VERTEX_SHADER,
    VERTEX_SHADER_SOURCE,
  )
  const fragmentShader = createShader(
    gl,
    gl.FRAGMENT_SHADER,
    FRAGMENT_SHADER_SOURCE,
  )

  if (!vertexShader || !fragmentShader) {
    return null
  }

  const program = gl.createProgram()
  if (!program) {
    gl.deleteShader(vertexShader)
    gl.deleteShader(fragmentShader)
    return null
  }

  gl.attachShader(program, vertexShader)
  gl.attachShader(program, fragmentShader)
  gl.linkProgram(program)
  gl.deleteShader(vertexShader)
  gl.deleteShader(fragmentShader)

  if (gl.getProgramParameter(program, gl.LINK_STATUS)) {
    return program
  }

  gl.deleteProgram(program)
  return null
}

const createTexture = (gl) => {
  const texture = gl.createTexture()
  if (!texture) {
    return null
  }

  gl.bindTexture(gl.TEXTURE_2D, texture)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)

  return texture
}

export const initializePostProcess = (viewport) => {
  if (!viewport.canvas) {
    return false
  }

  const gl = viewport.canvas.getContext('webgl', {
    alpha: false,
    antialias: false,
    depth: false,
    premultipliedAlpha: false,
    stencil: false,
  }) ??
    viewport.canvas.getContext('experimental-webgl', {
      alpha: false,
      antialias: false,
      depth: false,
      premultipliedAlpha: false,
      stencil: false,
    })

  if (!gl) {
    return false
  }

  const program = createProgram(gl)
  if (!program) {
    return false
  }

  const quadBuffer = gl.createBuffer()
  const sceneTexture = createTexture(gl)
  const lightTexture = createTexture(gl)

  if (!quadBuffer || !sceneTexture || !lightTexture) {
    return false
  }

  gl.bindBuffer(gl.ARRAY_BUFFER, quadBuffer)
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([
      -1,
      -1,
      1,
      -1,
      -1,
      1,
      1,
      1,
    ]),
    gl.STATIC_DRAW,
  )

  gl.clearColor(0, 0, 0, 1)
  gl.disable(gl.BLEND)
  gl.disable(gl.DEPTH_TEST)
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1)

  viewport.gl = gl
  viewport.postProcess = {
    lightTexture,
    program,
    quadBuffer,
    sceneTexture,
    uniforms: {
      bonusAmount: gl.getUniformLocation(program, 'u_bonus_amount'),
      hurtAmount: gl.getUniformLocation(program, 'u_hurt_amount'),
      light: gl.getUniformLocation(program, 'u_light'),
      noiseBoost: gl.getUniformLocation(program, 'u_noise_boost'),
      noiseSeed: gl.getUniformLocation(program, 'u_noise_seed'),
      renderSize: gl.getUniformLocation(program, 'u_render_size'),
      sceneDim: gl.getUniformLocation(program, 'u_scene_dim'),
      scene: gl.getUniformLocation(program, 'u_scene'),
      staticAmount: gl.getUniformLocation(program, 'u_static_amount'),
    },
    vertexPosition: gl.getAttribLocation(program, 'a_position'),
  }

  return true
}

export const resizePostProcess = (viewport) => {
  if (!viewport.gl) {
    return
  }

  viewport.gl.viewport(0, 0, viewport.screenWidth, viewport.screenHeight)
}

export const drawPostProcess = (viewport, session) => {
  if (!viewport.gl || !viewport.postProcess) {
    return false
  }

  const gl = viewport.gl
  const postProcess = viewport.postProcess

  gl.viewport(0, 0, viewport.screenWidth, viewport.screenHeight)
  gl.clear(gl.COLOR_BUFFER_BIT)
  gl.useProgram(postProcess.program)
  gl.bindBuffer(gl.ARRAY_BUFFER, postProcess.quadBuffer)
  gl.enableVertexAttribArray(postProcess.vertexPosition)
  gl.vertexAttribPointer(postProcess.vertexPosition, 2, gl.FLOAT, false, 0, 0)

  gl.activeTexture(gl.TEXTURE0)
  gl.bindTexture(gl.TEXTURE_2D, postProcess.sceneTexture)
  gl.texImage2D(
    gl.TEXTURE_2D,
    0,
    gl.RGBA,
    viewport.width,
    viewport.height,
    0,
    gl.RGBA,
    gl.UNSIGNED_BYTE,
    viewport.frameBytes,
  )
  gl.uniform1i(postProcess.uniforms.scene, 0)

  gl.activeTexture(gl.TEXTURE1)
  gl.bindTexture(gl.TEXTURE_2D, postProcess.lightTexture)
  gl.texImage2D(
    gl.TEXTURE_2D,
    0,
    gl.LUMINANCE,
    viewport.width,
    viewport.height,
    0,
    gl.LUMINANCE,
    gl.UNSIGNED_BYTE,
    viewport.lightBytes,
  )
  gl.uniform1i(postProcess.uniforms.light, 1)

  gl.uniform1f(postProcess.uniforms.bonusAmount, session.bonusTime / 255)
  gl.uniform1f(postProcess.uniforms.hurtAmount, session.hurtTime / 255)
  gl.uniform1f(
    postProcess.uniforms.noiseBoost,
    (session.started ? 14 : 56) / 255,
  )
  gl.uniform1f(postProcess.uniforms.noiseSeed, viewport.frameIndex + 1)
  gl.uniform2f(postProcess.uniforms.renderSize, viewport.width, viewport.height)
  gl.uniform1f(postProcess.uniforms.sceneDim, session.started ? 1 : 0.3)
  gl.uniform1f(postProcess.uniforms.staticAmount, session.started ? 0 : 0.32)

  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
  return true
}
