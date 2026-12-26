// Pieces the detailed renderer's shaders share: random texture, and the sky. All GLSL ES 3.00.

export const NOISE = `
float hash2(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
float noise2(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash2(i), hash2(i + vec2(1.0, 0.0)), f.x), mix(hash2(i + vec2(0.0, 1.0)), hash2(i + vec2(1.0, 1.0)), f.x), f.y);
}`;

// The sky's colour in a direction, without its clouds: also what shiny things reflect and what
// distance fades towards.
export const SKY = `
uniform vec3 uZenith;
uniform vec3 uHorizon;
uniform vec3 uSunGlow;
uniform vec3 uSun;
vec3 skyColor(vec3 d) {
  float h = clamp(d.y, 0.0, 1.0);
  vec3 c = mix(uZenith, uHorizon, pow(1.0 - h, 3.6));
  float s = max(0.0, dot(d, uSun));
  return c + uSunGlow * (pow(s, 5.0) * 0.16 * (1.0 - h * 0.6) + pow(s, 90.0) * 0.5);
}`;
