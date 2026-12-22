/**
 * Shared GLSL uniforms and utility functions prepended to garden and water fragment shaders:
 * - Repeating noise sampling (`field`, multi-octave `multi`)
 * - 3x3 PCF directional sun shadow map lookup (`shadowAt`)
 */
export const commonShaderChunk = /* glsl */ `
uniform float time;
uniform vec4 season;
uniform vec4 weather;
uniform vec2 night;
uniform vec4 boatPose;
uniform vec4 pavilionLight;
uniform mat4 shadowVP;
uniform sampler2D sunDepth;
uniform float shadowTexel;
uniform sampler2D detail;
uniform vec3 sun;

float field(vec2 p) {
  return texture2D(detail, p * (1. / 256.)).r;
}

float multi(vec2 p) {
  return field(p) * .47
    + field(p * 2.06) * .27
    + field(p * 4.19) * .15
    + field(p * 8.42) * .073
    + field(p * 17.) * .037;
}

float shadowAt(vec3 pos, float bias) {
  vec3 coord = (shadowVP * vec4(pos, 1.)).xyz * .5 + .5;
  if (any(greaterThan(abs(coord - .5), vec3(.499)))) return 1.;
  float a = 0.;
  for (int i = -1; i <= 1; i++) {
    for (int j = -1; j <= 1; j++) {
      float d = texture2D(sunDepth, coord.xy + vec2(float(i), float(j)) * shadowTexel).r;
      a += smoothstep(-.00034, .00012, d - coord.z + bias);
    }
  }
  return a / 9.;
}
`;
