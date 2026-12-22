/**
 * Shaders for flying red-crowned cranes.
 * When `#define WING 1` is active, shoulder/elbow/wrist flap angles (`pose`)
 * are integrated along the wingspan without stretching feathers.
 */
export const craneVertexShader = /* glsl */ `
uniform vec4 pose;
attribute vec3 pigment;
varying vec3 col;

void main() {
  vec3 p = position;
  vec3 n = normal;

  #ifdef WING
  float s = sign(p.z);
  float z = abs(p.z);
  // Angles at shoulder, elbow and wrist are integrated along the span.
  // The wrist also folds aft during recovery. No scaling of feathers.
  vec3 lengths = vec3(min(z, .393), clamp(z - .393, 0., .382), max(z - .775, 0.));
  vec3 sweep = pose.w * vec3(.075, -.27, .91);
  vec3 rise = sin(pose.xyz) * lengths;
  vec3 run = cos(pose.xyz) * lengths;
  float twist = mix(pose.x, pose.y, smoothstep(.31, .48, z));
  twist = mix(twist, pose.z, smoothstep(.68, .91, z));
  float flip = pose.w * smoothstep(.05, 1.25, z);
  float dy = p.y - .39 * flip * (p.x + .19);
  p.x += dot(run, sin(sweep));
  p.y = rise.x + rise.y + rise.z + dy * cos(twist);
  p.z = s * (dot(run, cos(sweep)) - dy * sin(twist));
  n.yz = mat2(cos(twist), -s * sin(twist), s * sin(twist), cos(twist)) * n.yz;
  n.x += .33 * flip;
  #endif

  n = normalize(normalMatrix * n);
  float light = .76 + .168 * n.y + .092 * n.x + .048 * abs(n.z);
  col = pigment * light + vec3(.054, .073, .089);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
}
`;

export const craneFragmentShader = /* glsl */ `
uniform vec2 night;
varying vec3 col;

void main() {
  vec3 c = mix(col, col * vec3(.34, .46, .68) + night.y * vec3(.3, .38, .5), night.x);
  gl_FragColor = vec4(c, 1.);
}
`;
