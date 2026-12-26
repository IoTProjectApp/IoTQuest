import * as THREE from '../vendor/three.module.min.js';

// The technician's gear, modelled here: a tool backpack with its pocket of tools, bottle and coil
// of cable, a belt with pouches, cargo pockets, a sleeve patch, a tablet, a toolbox and a knot of
// hair. Each is fitted to the body that wears it (Outline) in its rest pose, in metres, and comes
// as a group of at most three meshes (cloth, metal and what glows), so it costs little to draw.

const { cos, sin, PI, max, min, abs, hypot } = Math;
const v3 = (x, y, z) => new THREE.Vector3(x, y, z);

// Shapes of many colours collected into as few meshes as there are finishes.
const FINISH = {
  cloth: { roughness: 0.88 },
  metal: { roughness: 0.32, metalness: 0.75 },
  hard: { roughness: 0.45 },
};
let finishes = null;
const finish = (name) =>
  ((finishes ??= {})[name] ??= new THREE.MeshStandardMaterial({
    ...FINISH[name],
    vertexColors: true,
  }));
class Kit {
  constructor() {
    this.parts = {};
    this.extra = [];
  }
  // Adds a shape, moved and turned: at [x, y, z], turn [x, y, z].
  add(geometry, color, { at = [0, 0, 0], turn = [0, 0, 0], of = 'cloth' } = {}) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry;
    g.applyMatrix4(
      new THREE.Matrix4().compose(
        v3(...at),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(...turn)),
        v3(1, 1, 1),
      ),
    );
    (this.parts[of] ??= []).push([g, new THREE.Color(color)]);
    return this;
  }
  mesh(object) {
    this.extra.push(object);
    return this;
  }
  group(shadows) {
    const group = new THREE.Group();
    for (const [of, list] of Object.entries(this.parts)) {
      const total = list.reduce((n, [g]) => n + g.attributes.position.count, 0),
        position = new Float32Array(total * 3),
        normal = new Float32Array(total * 3),
        color = new Float32Array(total * 3);
      let i = 0;
      for (const [g, c] of list) {
        position.set(g.attributes.position.array, i * 3);
        normal.set(g.attributes.normal.array, i * 3);
        for (let k = 0; k < g.attributes.position.count; k++) c.toArray(color, (i + k) * 3);
        i += g.attributes.position.count;
      }
      const all = new THREE.BufferGeometry();
      all.setAttribute('position', new THREE.BufferAttribute(position, 3));
      all.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
      all.setAttribute('color', new THREE.BufferAttribute(color, 3));
      group.add(new THREE.Mesh(all, finish(of)));
    }
    for (const object of this.extra) group.add(object);
    group.traverse((o) => {
      if (o.isMesh) o.castShadow = shadows;
    });
    return group;
  }
}
// A box with rounded edges: w × h × d metres.
export function softBox(w, h, d, r = 0.02, steps = 3) {
  const g = new THREE.BoxGeometry(1, 1, 1, steps * 2, steps * 2, steps * 2).toNonIndexed(),
    p = g.attributes.position,
    n = g.attributes.normal,
    half = [w / 2, h / 2, d / 2],
    R = min(r, ...half);
  for (let i = 0; i < p.count; i++) {
    const at = [p.getX(i), p.getY(i), p.getZ(i)].map((v) => v * 2),
      // The outer steps make the corner; the middle ones the flat of each side.
      flat = at.map((v, k) => {
        const e = abs(v),
          edge = 1 - 1 / steps;
        return (
          Math.sign(v) *
          (e >= edge ? half[k] - R + ((e - edge) / (1 - edge)) * R : (e / edge) * (half[k] - R))
        );
      }),
      core = flat.map((v, k) => max(-half[k] + R, min(half[k] - R, v))),
      off = flat.map((v, k) => v - core[k]),
      l = hypot(...off);
    if (l > 1e-6) {
      const out = off.map((v) => v / l);
      p.setXYZ(i, ...core.map((v, k) => v + out[k] * R));
      n.setXYZ(i, ...out);
    } else p.setXYZ(i, ...flat);
  }
  return g;
}
// A flat slab with rounded corners seen from above: w × h (thick) × d, its corners r.
function slab(w, h, d, r) {
  const s = new THREE.Shape(),
    [x, z] = [w / 2, d / 2];
  s.moveTo(-x + r, -z)
    .lineTo(x - r, -z)
    .absarc(x - r, -z + r, r, -PI / 2, 0);
  s.lineTo(x, z - r).absarc(x - r, z - r, r, 0, PI / 2);
  s.lineTo(-x + r, z).absarc(-x + r, z - r, r, PI / 2, PI);
  s.lineTo(-x, -z + r).absarc(-x + r, -z + r, r, PI, PI * 1.5);
  const g = new THREE.ExtrudeGeometry(s, {
    depth: h,
    bevelEnabled: false,
    curveSegments: 5,
  });
  return g.translate(0, 0, -h / 2).rotateX(PI / 2);
}
// A flat strip through points, `width` across `side(i)` and as thick as a strap.
function strip(points, width, sides, thick = 0.006) {
  const position = [],
    push = (...list) => list.forEach((p) => position.push(p.x, p.y, p.z)),
    rows = points.map((p, i) => {
      const s = sides[i].clone().normalize(),
        along = points[min(i + 1, points.length - 1)]
          .clone()
          .sub(points[max(i - 1, 0)])
          .normalize(),
        out = v3(0, 0, 0).crossVectors(s, along).normalize();
      return [
        p.clone().addScaledVector(s, -width / 2),
        p
          .clone()
          .addScaledVector(s, -width / 2)
          .addScaledVector(out, thick),
        p
          .clone()
          .addScaledVector(s, width / 2)
          .addScaledVector(out, thick),
        p.clone().addScaledVector(s, width / 2),
      ];
    });
  for (let i = 1; i < rows.length; i++)
    for (let k = 0; k < 4; k++) {
      const [a, b, c, d] = [
        rows[i - 1][k],
        rows[i - 1][(k + 1) % 4],
        rows[i][(k + 1) % 4],
        rows[i][k],
      ];
      push(a, b, c, a, c, d);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.computeVertexNormals();
  return g;
}

// Where the surface of a body is, in its rest pose: the furthest of its points in a direction.
export class Outline {
  // points: [x, y, z, x, y, z…] of the torso and hips, clothes included.
  constructor(points) {
    this.points = points;
  }
  // From `from` (a Vector3) along `way` (a unit Vector3): how far out the body reaches there.
  reach(from, way, spread = 0.985) {
    const { points } = this;
    let far = 0;
    for (let i = 0; i < points.length; i += 3) {
      const x = points[i] - from.x,
        y = points[i + 1] - from.y,
        z = points[i + 2] - from.z,
        along = x * way.x + y * way.y + z * way.z;
      if (along > far && along * along > (x * x + y * y + z * z) * spread * spread) far = along;
    }
    return far;
  }
  // The same round a level ring at height y (a waist, a thigh): how far out at angle a.
  ring(centre, a, band = 0.025) {
    const { points } = this,
      [c, s] = [cos(a), sin(a)];
    let far = 0;
    for (let i = 0; i < points.length; i += 3) {
      if (abs(points[i + 1] - centre.y) > band) continue;
      const x = points[i] - centre.x,
        z = points[i + 2] - centre.z,
        along = x * c + z * s;
      if (along > far && along > hypot(x, z) * 0.955) far = along;
    }
    return far;
  }
}

// Fits a person out with the gear their outfit names (character-outfits.js: pack, toolbelt, cargo,
// patch) and a knot of hair (knot: its colour), over whatever clothes they have on. Returns
// [{ on: a bone's name, group }], each placed for the rest pose in the model's own space.
export function makeGear(root, outfit, body, { shadows = false, hair = null } = {}) {
  const made = [];
  root.updateMatrixWorld(true);
  const bone = (name) => root.getObjectByName('mixamorig' + name),
    where = (name) => bone(name)?.getWorldPosition(v3(0, 0, 0)),
    put = (name, group, rides = null) => {
      if (rides) group.userData.rides = rides;
      made.push({ on: 'mixamorig' + name, group });
    },
    outline = new Outline(bodyPoints(root));
  if (outfit.pack && bone('Spine2') && body.back && body.neckY)
    put('Spine2', toolPack(outfit.pack, body, outline, shadows), {
      most: 0.024,
    });
  if (outfit.toolbelt && bone('Hips') && body.waist)
    put('Hips', toolBelt(outfit.toolbelt, body, outline, shadows), {
      most: 0.012,
      speed: 21,
    });
  for (const [side, name] of [
    [1, 'Left'],
    [-1, 'Right'],
  ]) {
    if (outfit.cargo && bone(name + 'UpLeg') && bone(name + 'Leg')) {
      const hip = where(name + 'UpLeg'),
        knee = where(name + 'Leg');
      put(name + 'UpLeg', cargoPocket(outfit.cargo, side, hip, knee, outline, shadows));
    }
    if (outfit.patch && bone(name + 'Arm') && bone(name + 'ForeArm'))
      put(
        name + 'Arm',
        sleevePatch(
          outfit.patch,
          where(name + 'Arm'),
          where(name + 'ForeArm'),
          armTop(root, where(name + 'Arm').lerp(where(name + 'ForeArm'), 0.36)),
          shadows,
        ),
      );
  }
  if (outfit.knot && bone('Head') && body.head && hair) {
    const group = hairKnot(hair, shadows),
      { x, top, z, radius } = body.head;
    group.position.set(x, top - 0.05, z - radius * 0.98);
    put('Head', group);
  }
  return made;
}
// Every point of the torso, hips and thighs that shows, in the rest pose.
function bodyPoints(root) {
  const points = [],
    p = v3(0, 0, 0);
  root.traverse((mesh) => {
    if (!mesh.isSkinnedMesh || !mesh.visible) return;
    const { position, skinIndex, skinWeight } = mesh.geometry.attributes,
      wanted = mesh.skeleton.bones.map((b) => /Spine|Hips|UpLeg|Shoulder|Neck/.test(b.name));
    for (let i = 0; i < position.count; i++) {
      let best = 0;
      for (let k = 1; k < 4; k++)
        if (skinWeight.getComponent(i, k) > skinWeight.getComponent(i, best)) best = k;
      if (!wanted[skinIndex.getComponent(i, best)]) continue;
      p.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld);
      points.push(p.x, p.y, p.z);
    }
  });
  return points;
}
// How far above the bone the top of the sleeve is at a point along the arm.
function armTop(root, at) {
  const p = v3(0, 0, 0);
  let top = 0.03;
  root.traverse((mesh) => {
    if (!mesh.isSkinnedMesh || !mesh.visible) return;
    const { position } = mesh.geometry.attributes;
    for (let i = 0; i < position.count; i++) {
      p.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld);
      if (abs(p.x - at.x) < 0.02 && abs(p.z - at.z) < 0.025 && p.y - at.y < 0.12)
        top = max(top, p.y - at.y);
    }
  });
  return top;
}

const TOOLS = ['#c8372d', '#23262b', '#e0a21c', '#c8372d', '#2f6fae'];
// A screwdriver, handle up, standing at the origin.
function screwdriver(kit, color, [x, y, z], tilt = 0) {
  kit.add(new THREE.CapsuleGeometry(0.0095, 0.045, 3, 8), color, {
    at: [x, y + 0.035, z],
    turn: [0, 0, tilt],
    of: 'hard',
  });
  kit.add(new THREE.CylinderGeometry(0.004, 0.004, 0.05, 6), '#c9ced3', {
    at: [x + tilt * 0.03, y - 0.015, z],
    turn: [0, 0, tilt],
    of: 'metal',
  });
}

// The tool backpack, on the back: its body and lid, a pocket with tools standing in it, a steel
// bottle and a coil of cable at the sides, and straps over the shoulders fitted to the wearer.
export function toolPack({ color, trim, dark = '#2a2c30', logo = null }, body, outline, shadows) {
  const kit = new Kit(),
    { back, neckY, centreX = 0, chestFront = 0.1 } = body,
    top = neckY - 0.045,
    H = 0.37,
    W = 0.29,
    D = 0.125,
    // Resting on the back: as far out as the furthest part of it behind the pack.
    behind = outline
      ? -max(
          ...[-0.07, 0, 0.07].flatMap((x) =>
            [0.06, 0.15, 0.24].map((down) =>
              outline.reach(v3(centreX + x, top - down, back.z + 0.12), v3(0, 0, -1), 0.93),
            ),
          ),
        ) +
        back.z +
        0.12
      : back.z,
    z = behind - D / 2 - 0.004,
    y = top - H / 2;
  kit.add(softBox(W, H, D, 0.045), color, { at: [centreX, y, z] });
  // The lid, buckled down.
  kit.add(softBox(W + 0.012, 0.1, D + 0.02, 0.04), color, {
    at: [centreX, top - 0.028, z - 0.003],
  });
  kit.add(slab(W + 0.017, 0.007, D + 0.025, 0.045), trim, {
    at: [centreX, top - 0.074, z - 0.003],
  });
  for (const s of [-1, 1]) {
    kit.add(softBox(0.022, 0.13, 0.008, 0.003, 2), dark, {
      at: [centreX + s * 0.075, top - 0.1, z - D / 2 - 0.012],
    });
    kit.add(softBox(0.03, 0.022, 0.012, 0.004, 2), '#b9bec4', {
      at: [centreX + s * 0.075, top - 0.125, z - D / 2 - 0.014],
      of: 'metal',
    });
  }
  kit.add(new THREE.TorusGeometry(0.03, 0.006, 6, 14, PI), dark, {
    at: [centreX, top + 0.014, z + 0.03],
  });
  // The front pocket and the tools in it.
  const pocketZ = z - D / 2 - 0.024,
    pocketY = top - H + 0.1;
  kit.add(softBox(W * 0.84, 0.15, 0.055, 0.022), color, {
    at: [centreX, pocketY, pocketZ],
  });
  kit.add(slab(W * 0.84 + 0.005, 0.008, 0.06, 0.022), trim, {
    at: [centreX, pocketY + 0.06, pocketZ],
  });
  // Seams down its edges and a strap round the sides.
  for (const s of [-1, 1]) {
    kit.add(new THREE.CapsuleGeometry(0.0028, H - 0.13, 2, 6), trim, {
      at: [centreX + s * (W / 2 - 0.012), y - 0.03, z - D / 2 + 0.013],
    });
    kit.add(softBox(0.01, 0.02, D * 0.8, 0.004, 2), dark, {
      at: [centreX + s * (W / 2 + 0.002), y - 0.02, z],
    });
  }
  kit.add(softBox(W * 0.8, 0.05, 0.02, 0.006), dark, {
    at: [centreX, pocketY + 0.082, pocketZ + 0.006],
  });
  TOOLS.forEach((c, i) =>
    screwdriver(
      kit,
      c,
      [centreX - 0.085 + i * 0.034, pocketY + 0.098, pocketZ + 0.004],
      (i - 2) * 0.05,
    ),
  );
  // Pliers.
  for (const s of [-1, 1])
    kit.add(new THREE.CapsuleGeometry(0.0065, 0.05, 3, 6), '#d2452f', {
      at: [centreX + 0.092 + s * 0.011, pocketY + 0.125, pocketZ + 0.004],
      turn: [0, 0, s * -0.2],
      of: 'hard',
    });
  // A bottle on the right, a coil of cable on the left.
  kit.add(new THREE.CylinderGeometry(0.031, 0.031, 0.16, 16), '#c4cbd0', {
    at: [centreX + W / 2 + 0.026, y - 0.045, z - 0.01],
    of: 'metal',
  });
  kit.add(new THREE.CylinderGeometry(0.019, 0.024, 0.032, 14), '#2b2f36', {
    at: [centreX + W / 2 + 0.026, y + 0.05, z - 0.01],
    of: 'hard',
  });
  kit.add(softBox(0.076, 0.085, 0.085, 0.03), color, {
    at: [centreX + W / 2 + 0.02, y - 0.1, z - 0.01],
  });
  for (let i = 0; i < (logo ? 0 : 4); i++)
    kit.add(
      new THREE.TorusGeometry(0.052 + (i % 2) * 0.004, 0.0055, 6, 26),
      i % 2 ? '#3a3d42' : '#d9dde0',
      {
        at: [centreX - W / 2 + 0.05, pocketY - 0.012 + (i % 3) * 0.004, pocketZ - 0.03 - i * 0.006],
        turn: [0.08 * (i - 1), 0.1 * (i - 1.5), 0],
        of: 'hard',
      },
    );
  if (logo) kit.mesh(logoOn(logo, [centreX, pocketY - 0.012, pocketZ - 0.0292]));
  // Straps: from the pack's top, over each shoulder, down the chest and back under the arm to the
  // pack's foot, lying on whatever the wearer has on.
  if (outline)
    for (const s of [-1, 1]) {
      const centre = v3(centreX, top - 0.12, (behind + chestFront) / 2),
        // Where each part of the strap goes, before it is laid on the body.
        path = new THREE.CatmullRomCurve3([
          v3(centreX + s * 0.075, top - 0.03, behind),
          v3(centreX + s * 0.088, top + 0.03, behind + 0.05),
          v3(centreX + s * 0.094, top + 0.03, chestFront - 0.03),
          v3(centreX + s * 0.092, top - 0.06, chestFront + 0.03),
          v3(centreX + s * 0.096, top - 0.17, chestFront + 0.03),
          v3(centreX + s * 0.13, top - 0.27, chestFront - 0.02),
          v3(centreX + s * 0.16, top - 0.31, (behind + chestFront) / 2),
          v3(centreX + s * 0.12, top - H + 0.05, behind + 0.01),
        ]),
        points = path.getSpacedPoints(40).map((p) => {
          // Out from the middle of the body at that height, to its surface.
          const from = v3(p.x * 0.55 + centre.x * 0.45, min(p.y, top - 0.09), centre.z),
            way = p.clone().sub(from),
            l = way.length();
          way.divideScalar(l);
          const far = outline.reach(from, way, 0.97);
          return from.addScaledVector(way, (far || l) + 0.004);
        });
      for (let k = 0; k < 4; k++)
        for (let i = 1; i < points.length - 1; i++)
          points[i].lerp(
            points[i - 1]
              .clone()
              .add(points[i + 1])
              .multiplyScalar(0.5),
            0.5,
          );
      // Flat against the body: across the way it runs and the way out.
      const across = points.map((p, i) => {
        const along = points[min(i + 1, 40)].clone().sub(points[max(i - 1, 0)]),
          out = p.clone().sub(v3(centreX + s * 0.05, min(p.y, top - 0.09), centre.z));
        return v3(0, 0, 0).crossVectors(along, out).normalize();
      });
      const wide = points.slice(0, 26),
        thin = points.slice(25);
      kit.add(strip(wide, 0.044, across.slice(0, 26), 0.011), dark);
      kit.add(strip(points.slice(3, 24), 0.026, across.slice(3, 24), 0.0165), trim);
      kit.add(strip(thin, 0.02, across.slice(25), 0.006), dark);
    }
  return kit.group(shadows);
}
// Lettering and a small castle under a wireless sign, printed on cloth.
const logos = new Map();
function logoOn({ text, color }, at) {
  const key = text + color;
  if (!logos.has(key)) {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 160;
    const c = canvas.getContext('2d');
    c.fillStyle = c.strokeStyle = color;
    c.lineWidth = 7;
    c.lineCap = 'round';
    for (const r of [16, 32]) {
      c.beginPath();
      c.arc(128, 44, r, PI * 1.22, PI * 1.78);
      c.stroke();
    }
    for (const [x, w, h] of [
      [92, 18, 34],
      [119, 18, 52],
      [146, 18, 34],
    ]) {
      c.fillRect(x, 100 - h, w, h);
      c.beginPath();
      c.moveTo(x - 3, 100 - h);
      c.lineTo(x + w / 2, 80 - h);
      c.lineTo(x + w + 3, 100 - h);
      c.fill();
    }
    c.font = '700 46px system-ui, sans-serif';
    c.textAlign = 'center';
    c.fillText(text, 128, 148);
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 4;
    logos.set(
      key,
      new THREE.MeshStandardMaterial({
        map,
        transparent: true,
        roughness: 0.7,
        polygonOffset: true,
        polygonOffsetFactor: -2,
      }),
    );
  }
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.15, 0.094).rotateY(PI), logos.get(key));
  mesh.position.set(...at);
  return mesh;
}

// A belt round the hips with a buckle, a pouch of tools on the right and a meter on the left, both
// behind the hip, where the arms swing clear of them.
export function toolBelt(
  { color = '#33302c', pouch = '#3d3a35', low = 0 },
  body,
  outline,
  shadows,
) {
  const kit = new Kit(),
    { waist, hipsY } = body,
    centre = v3(waist.x, hipsY + 0.045 - low, waist.z),
    points = [],
    across = [];
  const n = 36,
    radii = Array.from({ length: n }, (_, i) => {
      const a = (i / n) * 2 * PI;
      return outline.ring(centre, a) || hypot(cos(a) * waist.rx, sin(a) * waist.rz);
    });
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * 2 * PI,
      r = (radii[(i + n - 1) % n] + 2 * radii[i % n] + radii[(i + 1) % n]) / 4 + 0.004;
    points.push(v3(centre.x + cos(a) * r, centre.y, centre.z + sin(a) * r));
    across.push(v3(0, 1, 0));
  }
  kit.add(strip(points, 0.045, across, 0.007), color);
  // Where something hangs on it, at an angle round it (0 is the wearer's left, a quarter is front).
  const on = (a, off = 0.02, down = 0.05) => {
    const i = Math.round(((a / (2 * PI)) * n + n) % n) % n,
      p = points[i];
    return {
      at: [p.x + cos(a) * off, p.y - down, p.z + sin(a) * off],
      turn: [0, -a + PI / 2, 0],
    };
  };
  kit.add(softBox(0.05, 0.038, 0.012, 0.005, 2), '#aeb4ba', {
    ...on(PI / 2, 0.012, 0),
    of: 'metal',
  });
  const right = on(PI * 1.23, 0.034, 0.068);
  kit.add(softBox(0.125, 0.13, 0.055, 0.016), pouch, right);
  kit.add(softBox(0.129, 0.034, 0.06, 0.012), color, {
    ...right,
    at: right.at.map((v, i) => v + (i === 1 ? 0.045 : 0)),
  });
  ['#d2452f', '#e0a21c', '#23262b'].forEach((c, i) => {
    const s = (i - 1) * 0.034;
    screwdriver(
      kit,
      c,
      [
        right.at[0] + Math.sin(PI * 1.23) * s,
        right.at[1] + 0.066,
        right.at[2] - Math.cos(PI * 1.23) * s,
      ],
      0.06 * (i - 1),
    );
  });
  // A small pouch behind it and a yellow meter with its dial on the left.
  kit.add(softBox(0.085, 0.1, 0.045, 0.014), pouch, on(PI * 1.55, 0.026, 0.05));
  const meter = on(-0.72, 0.03, 0.062);
  kit.add(softBox(0.068, 0.115, 0.034, 0.01), '#e0a21c', {
    ...meter,
    of: 'hard',
  });
  kit.add(softBox(0.052, 0.036, 0.036, 0.004, 2), '#20302f', {
    ...meter,
    at: [meter.at[0], meter.at[1] + 0.028, meter.at[2]],
    of: 'hard',
  });
  kit.add(new THREE.CylinderGeometry(0.016, 0.016, 0.038, 14).rotateX(PI / 2), '#2a2c30', {
    ...meter,
    at: [meter.at[0], meter.at[1] - 0.02, meter.at[2]],
    of: 'hard',
  });
  return kit.group(shadows);
}

// A pocket with a flap on the outside of a thigh, with pale edging. side: 1 for the left leg. (The
// right one lies flatter: the toolbox hangs beside it.)
export function cargoPocket({ color, trim }, side, hip, knee, outline, shadows) {
  const kit = new Kit(),
    y = hip.y + (knee.y - hip.y) * 0.62,
    centre = v3((hip.x + knee.x) / 2, y, (hip.z + knee.z) / 2),
    a = side > 0 ? 0 : PI,
    r = min(0.13, outline.ring(centre, a, 0.03) || 0.08),
    at = [centre.x + cos(a) * (r - (side > 0 ? 0.004 : 0.012)), y, centre.z - 0.004],
    turn = [0, -a + PI / 2, 0],
    up = (dy, out = 0) => [at[0] + cos(a) * out, y + dy, at[2]];
  kit.add(softBox(0.12, 0.145, 0.03, 0.012), color, { at, turn });
  kit.add(softBox(0.126, 0.05, 0.035, 0.01), color, {
    at: up(0.056, 0.002),
    turn,
  });
  kit.add(softBox(0.127, 0.008, 0.038, 0.004, 2), trim, {
    at: up(0.031, 0.002),
    turn,
  });
  kit.add(softBox(0.014, 0.014, 0.042, 0.004, 2), '#2a2c30', {
    at: up(0.043, 0.002),
    turn,
    of: 'hard',
  });
  return kit.group(shadows);
}

// A patch on the outside of an upper arm (the rest pose's arms are held straight out).
export function sleevePatch({ color, trim }, shoulder, elbow, radius, shadows) {
  const kit = new Kit(),
    at = shoulder.clone().lerp(elbow, 0.36);
  kit.add(softBox(0.062, 0.008, 0.05, 0.004, 2), trim, {
    at: [at.x, at.y + radius + 0.001, at.z],
  });
  kit.add(softBox(0.052, 0.01, 0.04, 0.004, 2), color, {
    at: [at.x, at.y + radius + 0.001, at.z],
  });
  return kit.group(shadows);
}

// The toolbox, hanging from its handle at the origin, its long side along x.
export function toolbox(color, shadows) {
  const kit = new Kit(),
    lid = new THREE.Color(color).multiplyScalar(0.72);
  kit.add(softBox(0.38, 0.125, 0.18, 0.014), color, {
    at: [0, -0.2, 0],
    of: 'hard',
  });
  kit.add(softBox(0.39, 0.052, 0.19, 0.014), lid, {
    at: [0, -0.112, 0],
    of: 'hard',
  });
  kit.add(softBox(0.394, 0.008, 0.194, 0.003, 2), '#22252a', {
    at: [0, -0.139, 0],
    of: 'hard',
  });
  for (const s of [-1, 1]) {
    for (const f of [-1, 1])
      kit.add(softBox(0.032, 0.05, 0.01, 0.004, 2), '#c3c9ce', {
        at: [s * 0.105, -0.14, f * 0.098],
        of: 'metal',
      });
    kit.add(new THREE.CylinderGeometry(0.007, 0.007, 0.085, 8), '#c3c9ce', {
      at: [s * 0.075, -0.05, 0],
      of: 'metal',
    });
  }
  kit.add(new THREE.CapsuleGeometry(0.0135, 0.14, 4, 10).rotateZ(PI / 2), '#22252a', {
    at: [0, -0.006, 0],
    of: 'hard',
  });
  return kit.group(shadows);
}

// A loose knot of hair, wound round itself, with a few ends out of place: at the origin, about
// 10 cm across.
export function hairKnot(material, shadows) {
  const group = new THREE.Group(),
    shapes = [new THREE.SphereGeometry(0.034, 18, 14).scale(1.08, 0.9, 1)];
  // Locks wound round it, each its own way.
  for (let k = 0; k < 17; k++) {
    const tilt = new THREE.Quaternion().setFromEuler(
        new THREE.Euler(sin(k * 2.1) * 0.75, k * 1.13, cos(k * 1.7) * 0.6),
      ),
      points = [];
    for (let i = 0; i <= 18; i++) {
      const a = k * 0.9 + (i / 18) * PI * 1.35,
        r = 0.0375 + sin((i / 18) * PI) * 0.0075 + (k % 3) * 0.0012;
      points.push(v3(cos(a) * r, sin(i * 0.5 + k) * 0.004, sin(a) * r).applyQuaternion(tilt));
    }
    shapes.push(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 26, 0.0095 + (k % 2) * 0.0025, 7),
    );
  }
  // Wisps that have worked loose, curling back down.
  for (let i = 0; i < 7; i++) {
    const a = i * 2.4 + 0.5,
      from = v3(cos(a) * 0.04, sin(a) * 0.034, sin(i * 1.7) * 0.03),
      mid = from.clone().multiplyScalar(1.42),
      tip = from
        .clone()
        .multiplyScalar(1.55)
        .add(v3(0, -0.022, -0.006));
    shapes.push(
      new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(from, mid, tip), 8, 0.0018, 4),
    );
  }
  for (const g of shapes) {
    const mesh = new THREE.Mesh(g, material);
    mesh.castShadow = shadows;
    group.add(mesh);
  }
  return group;
}
