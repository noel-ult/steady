// The renderer and the fallback generator use the same local, pinned CC0 mesh.
// Illustrated angles are absolute degrees, positive towards screen-right
// for yaw and down for pitch. A camera pose never estimates the user's gaze.
export type HeadPose = { yaw: number, pitch: number, gazeYaw?: number, gazePitch?: number }
export const neutral: HeadPose = { yaw: 0, pitch: 0 }

// Keep a whole bust in frame. These bounds affect the picture only.
function angle(value: number, limit: number) {
  return Number.isFinite(value) ? Math.round(Math.min(limit, Math.max(-limit, value)) * 10) / 10 : 0
}

export function displayPose({ yaw, pitch, gazeYaw, gazePitch }: HeadPose): HeadPose {
  const pose: HeadPose = { yaw: angle(yaw, 30), pitch: angle(pitch, 20) }
  if (gazeYaw !== undefined) pose.gazeYaw = angle(gazeYaw, 30)
  if (gazePitch !== undefined) pose.gazePitch = angle(gazePitch, 20)
  return pose
}

// The centre, six turns and six nods on either side fit in a 5 × 5 sheet.
export const sheetSize = 5
export const stillPoses: HeadPose[] = [neutral]
for (const sign of [-1, 1]) {
  for (let i = 1; i <= 6; i++) stillPoses.push({ yaw: sign * i * 5, pitch: 0 })
  for (let i = 1; i <= 6; i++) stillPoses.push({ yaw: 0, pitch: sign * i * 3 })
}

export function nearestStill({ yaw, pitch }: HeadPose, previous = -1) {
  let index = 0, best = Infinity
  for (const [i, pose] of stillPoses.entries()) {
    const distance = (yaw - pose.yaw) ** 2 + (pitch - pose.pitch) ** 2
    if (distance < best) {
      best = distance
      index = i
    }
  }
  // Avoid toggling between two stills as a noisy estimate hovers near their
  // midpoint. The extra half-degree affects only the fallback illustration.
  const last = stillPoses[previous]
  if (last && previous !== index) {
    const next = stillPoses[index]
    const separation = Math.hypot(next.yaw - last.yaw, next.pitch - last.pitch)
    const improvement = (yaw - last.yaw) ** 2 + (pitch - last.pitch) ** 2 - best
    if (improvement <= 2 * .5 * separation) return previous
  }
  return index
}

const vertex = `#version 300 es
  in vec3 position;
  in vec3 normal;
  in vec2 texcoord;
  out vec2 uv;
  out vec3 surface;
  out vec3 coords;
  uniform vec2 rotation;
  void main() {
    float c = cos(rotation.x), s = sin(rotation.x);
    float p = cos(rotation.y), q = sin(rotation.y);
    mat3 Y = mat3(c,0.,-s, 0.,1.,0., s,0.,c);
    mat3 X = mat3(1.,0.,0., 0.,p,q, 0.,-q,p);
    // Blend the head rotation into a stationary lower neck.
    vec3 pivot = vec3(0.,-.15,.04);
    float weight = max(smoothstep(-.72,-.34,position.y),smoothstep(.21,.39,position.z));
    vec3 v = mix(position,Y*X*(position-pivot)+pivot,weight);
    gl_Position = vec4(v.x*.736,v.y*.92,-v.z*.75,1.);
    surface = mix(normal,Y*X*normal,weight);
    uv = texcoord;
    coords = position;
  }`

const fragment = `#version 300 es
  precision highp float;
  in vec2 uv;
  in vec3 surface;
  in vec3 coords;
  out vec4 color;
  uniform sampler2D tex;
  uniform vec2 eyeOffset;
  void main() {
    vec3 n = normalize(surface);
    float key = max(dot(normalize(vec3(-.6,.9,1.4)),n),0.);
    vec2 sampleUV = uv;
    // The mesh has painted eyes. In teaching examples, shift each iris
    // within its own eyelids, leaving the rest of the face unchanged.
    if (any(notEqual(eyeOffset, vec2(0.)))) {
      vec2 eye = vec2(abs(coords.x-.001)-.2, coords.y-.146);
      float mask = 1.-smoothstep(.5,1.,length(eye/vec2(.087,.036)));
      mat2 modelStep = mat2(dFdx(coords.xy),dFdy(coords.xy));
      mat2 uvStep = mat2(dFdx(uv),dFdy(uv));
      if (coords.z>.30 && mask>0. && abs(determinant(modelStep))>.0000001) {
        vec2 offset = sin(eyeOffset)*vec2(.077,-.043);
        sampleUV += mask*uvStep*inverse(modelStep)*offset;
      }
    }
    vec3 albedo = textureGrad(tex,sampleUV,dFdx(uv),dFdy(uv)).rgb;
    // Soften the pale seam along both temples.
    float rim = smoothstep(.28,.42,abs(coords.x))*step(-.5,coords.y);
    float edge = smoothstep(.8,.93,min(albedo.r,min(albedo.g,albedo.b)));
    albedo = mix(albedo,vec3(.88,.67,.58),rim*edge);
    color = vec4(albedo*(.80+.32*key),1.);
  }`

export async function createBust(gl: WebGL2RenderingContext, model: ArrayBuffer) {
  const header = new DataView(model)
  if (model.byteLength !== 1644208 || header.getUint32(0, true) !== 0x46546c67) throw Error('Invalid head')
  const length = header.getUint32(12, true)
  const manifest = JSON.parse(new TextDecoder().decode(new Uint8Array(model, 20, length)))
  const part = (i: number) => {
    const { byteOffset, byteLength } = manifest.bufferViews[i]
    return new Uint8Array(model, 28 + length + byteOffset, byteLength)
  }

  const skin = await createImageBitmap(new Blob([part(4)], { type: 'image/jpeg' }))
  try {
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture())
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, skin)
    gl.generateMipmap(gl.TEXTURE_2D)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
  } finally {
    skin.close()
  }

  const program = gl.createProgram()!
  for (const [kind, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
    const shader = gl.createShader(kind)!
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    gl.attachShader(program, shader)
    gl.deleteShader(shader)
  }
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error('Head shader unavailable')
  gl.useProgram(program)
  for (const [i, name] of ['position', 'normal', 'texcoord'].entries()) {
    const attr = gl.getAttribLocation(program, name)
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ARRAY_BUFFER, part(i), gl.STATIC_DRAW)
    gl.enableVertexAttribArray(attr)
    gl.vertexAttribPointer(attr, i === 2 ? 2 : 3, gl.FLOAT, false, 0, 0)
  }
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, part(3), gl.STATIC_DRAW)
  gl.enable(gl.DEPTH_TEST)
  gl.clearColor(.826, .923, .91, 1)
  const rotation = gl.getUniformLocation(program, 'rotation')
  const eyes = gl.getUniformLocation(program, 'eyeOffset')
  const radians = Math.PI / 180
  const count = manifest.accessors[3].count
  return (pose: HeadPose, fixedGaze = false) => {
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
    // Sampling the texture in the opposite direction moves the painted
    // irises towards the target. At matching head and gaze angles the eyes
    // are centred in their sockets, as they are in a plain mirror pose.
    const gazeYaw = fixedGaze ? 0 : pose.gazeYaw ?? pose.yaw
    // Moving between opposite vertical targets can double the offset.
    // Limit that texture shift to keep the iris inside the painted eyelid.
    const eyePitch = fixedGaze ? pose.pitch : angle(pose.pitch - (pose.gazePitch ?? pose.pitch), 8)
    gl.uniform2f(eyes, (pose.yaw - gazeYaw) * radians, eyePitch * radians)
    gl.uniform2f(rotation, pose.yaw * radians, pose.pitch * radians)
    gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_INT, 0)
  }
}
