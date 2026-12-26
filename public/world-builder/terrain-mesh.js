// The ground of a World Builder world as a three.js mesh: drawn the same way in the editor and on
// the world's own page (world-play.js).
import * as THREE from '../vendor/three.module.min.js';
import { AIR, SKY } from '../world/detail-shaders.js';
import { terrainSurface } from './terrain.js';

const linear = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);

export function terrainGeometry(terrain) {
  const surface = terrainSurface(terrain),
    g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(surface.positions, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(surface.normals, 3));
  // three.js lights in linear colour: the surfaces' colours are sRGB.
  g.setAttribute('color', new THREE.BufferAttribute(surface.colors.map(linear), 3));
  g.setIndex(new THREE.BufferAttribute(surface.indices, 1));
  g.computeBoundingSphere();
  return g;
}

// Mottled, darker ground with blades and grain close up, for the detailed renderer's light.
const NATURAL_HEAD = `
varying vec3 vGround;
float groundHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float groundNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(groundHash(i), groundHash(i + vec2(1.0, 0.0)), f.x),
    mix(groundHash(i + vec2(0.0, 1.0)), groundHash(i + vec2(1.0, 1.0)), f.x), f.y);
}
`;
const NATURAL = `
  float leafy = smoothstep(0.03, 0.12, diffuseColor.g - max(diffuseColor.r, diffuseColor.b));
  float wide = groundNoise(vGround.xz * 0.16), mid = groundNoise(vGround.xz * 1.1);
  float close = 1.0 - smoothstep(10.0, 45.0, length(vViewPosition));
  float fine = mix(0.5, groundNoise(vGround.xz * vec2(21.0, 34.0)) * 0.6 + groundNoise(vGround.xz * 70.0) * 0.4, close);
  diffuseColor.rgb *= mix(vec3(0.72), vec3(0.3, 0.34, 0.24), leafy);
  diffuseColor.rgb *= (0.72 + wide * 0.35 + mid * 0.2) * (0.55 + fine * 0.9);
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.24, 1.02, 0.82), leafy * wide * 0.5);
`;
// The same air between it and the eye as everything else has, and darker when it is wet.
const AIR_HEAD = `
uniform float uHaze;
uniform float uFogOffset;
uniform float uWet;
uniform vec3 uEye;
${SKY}
${AIR}
`;
const WET = `
  diffuseColor.rgb *= 1.0 - uWet * 0.38;
`;
const THROUGH_AIR = `
  float groundAway = distance(uEye, vGround);
  gl_FragColor.rgb = seenThroughAir(gl_FragColor.rgb, (uEye - vGround) / groundAway, groundAway, vGround.y);
`;
const natural = (light) => (shader) => {
  Object.assign(shader.uniforms, light);
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vGround;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGround = position;');
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', '#include <common>' + NATURAL_HEAD + AIR_HEAD)
    .replace('#include <color_fragment>', '#include <color_fragment>' + NATURAL + WET)
    .replace('#include <opaque_fragment>', '#include <opaque_fragment>' + THROUGH_AIR);
};

// `light`: the detailed renderer's light (its uniforms), or nothing for the plain look.
export function terrainMesh(terrain, light) {
  const mesh = new THREE.Mesh(
    terrain ? terrainGeometry(terrain) : new THREE.BufferGeometry(),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0 }),
  );
  if (light) mesh.material.onBeforeCompile = natural(light);
  mesh.receiveShadow = true;
  mesh.castShadow = true;
  return mesh;
}
