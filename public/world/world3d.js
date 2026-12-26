import { buildWorldModel } from './build-world.js';
import { updateHouse } from './house-front.js';
import { openBuildings } from './open-roofs.js';
import { prepareWorldMaterials, worldSunlight } from './world-materials.js';
import { WebGLWorldRenderer, color } from './world-renderer-webgl.js';
import { updateCommunityWorld, STREET_LIGHT_LEVEL } from './community-world.js';
import { landmarkLevels, updateLandmarkCourt } from './landmark-court.js';
import {
  addOwnSpot,
  clearView,
  removeOwnSpot,
  siteLamps,
  spotRoom,
  updateIotSites,
} from './iot-sites.js';
import { siteNamed } from './iot-site-list.js';
import { COURT } from './landmark-places.js';
import { updateLandscape } from './landscape.js';
import { drivewayHeight } from './home-driveway.js';
import { isHousehold } from '../people/section-residents.js';
import { isWoman } from '../people/people-cast.js';
import { castingFor, wornBy } from '../people/townsfolk.js';
import { GivingWay, TechnicianBody } from './technician-body.js';
import { WalkGround } from './walk-ground.js';
import { scatterLoose } from './loose-spots.js';
import { isWomansBody, knownModel } from '../people/character-models.js';
import { CLIPS } from '../people/character-clips.js';
import { settingsFor, dressed, knownClip } from '../people/character-settings.js';
import { Reactions, conditionsFrom } from '../people/character-reactions.js';
import { strideScale } from '../people/character-appearance.js';
import { legsOf } from '../people/character-models.js';
import { Gait } from '../people/gait.js';
import { hash, PHYSICAL, standing, STOOD } from '../people/liveliness.js';
import { Company, faceOf } from '../people/company.js';
import { technicianLook } from '../people/character-outfits.js';
import { bodyOf, buildDevice, mountDevices } from './device-objects.js';
import { buildWiring } from './device-wiring.js';
import { closeUp } from './close-up.js';
import { LivingResults } from './living-results.js';
import { glow } from './device-kit.js';
import { wireStates } from '../sim/pins.js';
import { locationById } from '../game/locations.js';
import { skyTime, DEFAULT_OBSERVER } from './astronomy.js';
import {
  multiply,
  perspective,
  lookAt,
  projectPoint,
  toWorld,
  fromWorld,
  clamp,
  resolveMove,
  findFree,
  deviceState,
  deviceSpots,
  communityRoomBounds,
  screenRay,
  rayBox,
} from './world-math.js';
import { createWorldModel } from './world-model.js';
import { routineFor, routinePose } from '../people/people-settings.js';
import { updateClouds } from './clouds.js';
// Left-right flip used to draw mirrored homes.
const MIRROR = new Float32Array([-1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
import { weatherEffects } from '../game/weather.js';
import { updateSky, lightningFlash } from './sky.js';
import { updateAnimals } from './animals.js';
import { updateFarm } from './farm-assets.js';
// Where the camera stands to see the landmark from its forecourt.
const LANDMARK_VIEW = { pitch: -0.06, yaw: 0.12, distance: 22 };
// How the technician is first seen on arriving somewhere: from the garden, with the house beyond.
const ARRIVAL = { pitch: 0.36, yaw: -0.9, distance: 9 };
// Re-exported for the tests and tools that import them from here.
export { frustumTest, isSoftwareRenderer } from './world-renderer-webgl.js';
// Whether a point is on the home's own property.
const atHome = (x, z) => Math.abs(x) < 15 && Math.abs(z) < 13.4;
// How far off (metres) people turn their heads to the technician.
const NOTICE = 4.6;
// Re-exported for the editor and the tools that import it from here.
export { buildWorldModel };
// Which way of walking someone has: a clip set in the Character Editor, or one of two, always the
// same for the same person.
const walkOf = (key, woman, set) =>
  set.walk
    ? knownClip(set.walk)
    : (woman ? 'FemaleWalk' : 'Walking') + (hash(key) % 5 < 2 ? 'Easy' : '');
// How long someone's legs are against the clips'.
const legsFor = (look) => legsOf(look.model) * strideScale(look.appearance);
// Someone's clips as they move (gait.js): stepping at the pace they go, blended into standing as
// they stop. A walk set in the Character Editor that has no stride plays as a loop instead.
function movingClips(gait, still, loop, { walk, run }, moved, dt, legs, stretch) {
  if (!CLIPS[walk]?.stride) {
    const { pace } = gait.update(moved, dt, { walk: 'Walking', legs });
    return { pace, reach: 1, clips: blend([{ ...loop(walk), weight: 1 }], still, pace) };
  }
  const { clips, pace, reach, planted } = gait.update(moved, dt, { walk, run, legs, stretch });
  return { pace, reach, planted, clips: blend(clips, still, pace) };
}
const blend = (moving, still, pace) =>
  [
    ...moving.map((c) => ({ ...c, weight: c.weight * pace })),
    { ...still, weight: 1 - pace },
  ].filter((c) => c.weight > 0.001);
// How far a device's foot reaches, each way.
const ONTO = [
  [0, 0],
  [0.2, 0],
  [-0.2, 0],
  [0, 0.2],
  [0, -0.2],
];
// Whose feet leave the ground of themselves.
const LEAPING = /^(basketball|football|child):/;
// The devices that blow at the curtains.
const BLOWERS = ['fan', 'ac'];
// Most simulated seconds one frame advances the community; 360× at 60 fps is about 6 s.
const MAX_SIM_STEP = 10;
// How often the game's clock moves on (TICK_MS in game.js), in milliseconds.
const TICK_MS = 200;
export class World3D {
  // createRenderer(canvas) picks another renderer (see world-renderer-three.js); it takes the
  // same frame description as WebGLWorldRenderer.
  constructor(
    canvas,
    { getState, onFrame, onError, onRecover, onBuildingSelect, createRenderer } = {},
  ) {
    this.canvas = canvas;
    this.getState = getState;
    this.onFrame = onFrame;
    this.onBuildingSelect = onBuildingSelect;
    this.onError = onError;
    this.onRecover = onRecover;
    this.renderer = createRenderer?.(canvas) ?? new WebGLWorldRenderer(canvas);
    this.gl = this.renderer.gl;
    this.model = buildWorldModel(getState?.().locationId);
    // The technician's own weight and speed, and the people they walk into.
    this.body = new TechnicianBody();
    this.givingWay = new GivingWay();
    // Who is talking with whom.
    this.company = new Company();
    this.setLoose();
    prepareWorldMaterials(this.model);
    this.yaw = 0.32;
    this.pitch = this.communityPitch;
    this.distance = this.model.farm ? 320 : 280;
    this.target = [
      this.model.community.origin.x + (this.model.farm ? 36 : 72),
      0.5,
      this.model.community.origin.z,
    ];
    this.currentTarget = [...this.target];
    this.currentDistance = this.distance;
    this.communityView = true;
    this.follow = false;
    this.overview = true;
    this.deviceObjects = [];
    this.deviceSignature = '';
    // Work standing at other places in the town, by the place's name (syncPlaced).
    this.placed = new Map();
    this.fanAngle = 0;
    this.results = new LivingResults();
    this.walkPhase = 0;
    this.lastPlayer = null;
    this.heading = 0;
    this.lastTime = 0;
    this.disposed = false;
    this.controlListeners = [];
    this.visualClock = 0;
    // Clips people play when something happens (character-reactions.js).
    this.reactions = new Reactions();
    this.drag = null;
    this.matrix = null;
    this.day = 1;
    this.contextLost = false;
    this.renderFailed = false;
    this.bindControls();
    this.frame = this.frame.bind(this);
    this.frameId = requestAnimationFrame(this.frame);
  }
  get geometries() {
    return this.renderer.geometries;
  }
  bindControls() {
    const c = this.canvas;
    const on = (type, handler, options) => {
      c.addEventListener(type, handler, options);
      this.controlListeners.push([type, handler, options]);
    };
    // Only the pointer that started a drag steers it; a second finger would otherwise take over
    // the drag state and make the camera jump between the two touch points. A second finger
    // instead pinches: the spread between the two fingers zooms, and the first finger's position
    // keeps being tracked (without orbiting) so lifting either finger does not jump the camera.
    const other = (e) => this.drag && e.pointerId !== this.drag.id;
    const pinching = (e) => this.pinch && e.pointerId === this.pinch.id;
    const spread = () => Math.hypot(this.pinch.x - this.drag.x, this.pinch.y - this.drag.y) || 1;
    const endPinch = () => {
      this.pinch = null;
    };
    on('pointerdown', (e) => {
      if (e.button !== 0 && e.button !== 2) return;
      if (this.drag) {
        if (this.pinch || e.pointerType === 'mouse') return;
        this.pinch = { id: e.pointerId, x: e.clientX, y: e.clientY };
        this.pinch.start = spread();
        this.pinch.distance = this.distance;
        this.pinch.zoom = this.skyZoom || 1;
        // A pinch is never a click on a building.
        this.drag.travel = Infinity;
        c.setPointerCapture(e.pointerId);
        return;
      }
      this.drag = { x: e.clientX, y: e.clientY, travel: 0, button: e.button, id: e.pointerId };
      c.setPointerCapture(e.pointerId);
      c.style.cursor = 'grabbing';
      c.focus();
    });
    on('pointermove', (e) => {
      if (!this.drag) return;
      if (this.pinch && (pinching(e) || !other(e))) {
        const finger = pinching(e) ? this.pinch : this.drag;
        finger.x = e.clientX;
        finger.y = e.clientY;
        const ratio = this.pinch.start / spread();
        if (this.skyView) this.skyZoom = clamp(this.pinch.zoom / ratio, 1, 3);
        else
          this.distance = clamp(
            this.pinch.distance * ratio,
            5,
            this.communityView ? 330 : this.landscapeView ? 90 : 55,
          );
        return;
      }
      if (other(e)) return;
      const dx = e.clientX - this.drag.x,
        dy = e.clientY - this.drag.y;
      this.yaw -= dx * 0.007;
      this.pitch = clamp(this.pitch + dy * 0.006, this.lowestPitch, this.skyView ? 0.15 : 1.2);
      this.drag = {
        ...this.drag,
        x: e.clientX,
        y: e.clientY,
        travel: this.drag.travel + Math.hypot(dx, dy),
      };
    });
    const end = () => {
      this.drag = null;
      this.pinch = null;
      c.style.cursor = 'grab';
    };
    // Lifting the first finger of a pinch hands the drag to the second, from where it is now.
    const handOver = () => {
      const { id, x, y } = this.pinch;
      this.drag = { ...this.drag, id, x, y };
      endPinch();
    };
    on('pointerup', (e) => {
      if (pinching(e)) return endPinch();
      if (other(e)) return;
      if (this.pinch) return handOver();
      const click = this.drag?.button === 0 && this.drag.travel < 5;
      end();
      if (click && (this.communityView || this.landscapeView) && this.onBuildingSelect) {
        const rect = c.getBoundingClientRect();
        const type = this.pickCommunityBuilding(e.clientX - rect.left, e.clientY - rect.top);
        if (type) this.onBuildingSelect(type);
      }
    });
    const cancel = (e) => {
      if (pinching(e)) endPinch();
      else if (this.drag && !other(e)) this.pinch ? handOver() : end();
    };
    on('pointercancel', cancel);
    on('lostpointercapture', cancel);
    on('contextmenu', (e) => e.preventDefault());
    on(
      'wheel',
      (e) => {
        e.preventDefault();
        if (this.skyView) this.skyZoom = clamp((this.skyZoom || 1) - e.deltaY * 0.001, 1, 3);
        else
          this.distance = clamp(
            this.distance + e.deltaY * (this.inspecting ? 0.004 : 0.018),
            this.inspecting ? 0.8 : 5,
            this.communityView ? 330 : this.landscapeView ? 90 : 55,
          );
      },
      { passive: false },
    );
    on('webglcontextlost', (e) => {
      // preventDefault lets the browser restore the context; rendering resumes on restore.
      e.preventDefault();
      this.contextLost = true;
      cancelAnimationFrame(this.frameId);
      if (this.graphicsSuspended) return;
      this.onError?.(
        '3D graphics connection was lost. Waiting for it to recover; reload the page if the view does not return.',
      );
    });
    on('webglcontextrestored', () => {
      if (this.disposed) return;
      try {
        this.renderer.restore();
      } catch (e) {
        this.onError?.('3D graphics could not be restored: ' + e.message + ' Reload the page.');
        return;
      }
      this.contextLost = false;
      this.renderFailed = false;
      this.onRecover?.();
      cancelAnimationFrame(this.frameId);
      this.frameId = requestAnimationFrame(this.frame);
    });
  }
  // While the travel globe is shown the world stops drawing but keeps its context. Losing it
  // needed an answer from the GPU, which waited for every frame still queued (seconds on
  // software WebGL) while the page ignored clicks, and coming back rebuilt every shader.
  releaseGraphics() {
    if (!this.gl || this.disposed || this.graphicsSuspended) return false;
    this.graphicsSuspended = true;
    cancelAnimationFrame(this.frameId);
    return true;
  }
  restoreGraphics() {
    if (!this.graphicsSuspended || this.disposed) return false;
    this.graphicsSuspended = false;
    cancelAnimationFrame(this.frameId);
    if (!this.contextLost) this.frameId = requestAnimationFrame(this.frame);
    return true;
  }
  // The city's name for its realm and the view of it, where the renderer draws one (see
  // world/realm/); null elsewhere, and the open country is shown instead.
  get realm() {
    return this.renderer.outlook?.(this.model) || null;
  }
  // The realm's great building and its islands stand beyond the town, so the camera may look
  // further up at them.
  get lowestPitch() {
    if (this.skyView) return -1.55;
    // Standing at the landmark, the camera may look up at it from near the ground.
    if (this.atLandmark) return this.follow ? 0.02 : LANDMARK_VIEW.pitch;
    if (!this.realm) return 0.25;
    // Only the landscape view looks at something high enough to stay above the ground from below it.
    return this.landscapeView ? -0.045 : this.communityView ? 0.14 : 0.04;
  }
  get communityPitch() {
    return this.realm ? 0.46 : 0.85;
  }
  // Looks out over the realm from the garden at the town's edge. A mirrored home sees the mirror
  // image, so its camera stands on the other side.
  viewRealm(zoom = 1) {
    const { target, distance, pitch, yaw } = this.realm;
    this.target = [...target];
    this.distance = distance / Math.max(0.6, zoom);
    // The way it is seen on arriving; after that the player turns the camera, and zooming keeps it.
    if (this.realmSeen !== this.model) {
      this.realmSeen = this.model;
      this.pitch = pitch;
      this.yaw = this.model.mirrored ? -yaw : yaw;
    }
    // From any further back, as a narrow view would otherwise stand, houses are in the way.
    this.overview = false;
  }
  // How high above the forecourt to look: up at the building from a distance or from low down, and
  // at the technician's hands from close by or from above.
  landmarkGaze() {
    const up = clamp(1 - this.pitch / 0.8, 0, 1);
    return COURT.y + 0.8 + Math.max(0, this.distance - 7) * 0.19 * up;
  }
  setView(view, focus, zoom = 1) {
    this.leaveDevice();
    // The low view on arriving is only for there: rooms and buildings are seen from the usual side.
    if (this.arrived) {
      this.arrived = false;
      this.yaw = 0.32;
      this.pitch = this.communityPitch;
    }
    const arriving = view === 'detail' && !!focus?.[3]?.landmark,
      leaving = this.atLandmark && !arriving;
    if (view !== 'landscape') this.realmSeen = null;
    if (leaving) this.pitch = 0.73;
    this.atLandmark = arriving && (this.atLandmark || 'arriving');
    if (view === 'world' || view === 'community') {
      this.communityView = true;
      this.skyView = false;
      this.landscapeView = false;
      this.follow = false;
      this.overview = true;
      this.target = [
        this.model.community.origin.x + (this.model.farm ? 36 : 72),
        0.5,
        this.model.community.origin.z,
      ];
      this.distance = (this.model.farm ? 320 : 280) / Math.max(0.7, zoom);
      this.pitch = this.communityPitch;
      return;
    }
    if (view === 'sky' && !this.skyView) this.pitch = -0.35;
    else if (view === 'landscape' && !this.landscapeView) this.pitch = 0.58;
    else if (view !== 'sky' && view !== 'landscape' && (this.skyView || this.landscapeView))
      this.pitch = 0.73;
    this.communityView = view === 'community';
    this.landscapeView = view === 'landscape';
    this.skyView = view === 'sky';
    this.skyZoom = zoom;
    this.follow = false;
    this.overview = view === 'world' || view === 'landscape';
    this.target = focus ? toWorld({ x: focus[1], y: focus[2] }) : [0, 0, 0];
    if (view === 'detail' && focus?.[3]?.recreation) {
      const b = this.model.community.sim.map.buildings.find(
        (b) => b.type === focus[3].communityType,
      );
      if (b)
        this.target = [
          this.model.community.origin.x + b.x,
          0.75,
          this.model.community.origin.z + b.z,
        ];
    }
    if (view === 'landscape' && this.model.farm && !focus) this.target = [8, 0.35, 20];
    this.target[1] = view === 'detail' ? 0.75 : 0.35;
    this.distance = clamp(
      (view === 'landscape'
        ? this.model.farm
          ? 105
          : 68
        : view === 'world'
          ? 35
          : view === 'detail'
            ? {
                factory: 28,
                warehouse: 25,
                shop: 23,
                office: 24,
                roads: 14,
                parking: 22,
                residence1: 18,
                residence2: 18,
                residence3: 18,
                residence4: 18,
                residence5: 18,
                residence6: 18,
                pool: 40,
                gym: 40,
                park: 35,
                playground: 35,
                playground2: 40,
                basketball: 36,
                hospital: 24,
                school: 28,
                police: 24,
                fire: 24,
                landmark: LANDMARK_VIEW.distance,
              }[focus?.[3]?.communityType] ||
              (focus?.[3]?.ownSpot ? 7 : focus?.[3]?.site ? 9.5 : 11)
            : 25) /
        (view === 'landscape'
          ? Math.max(0.6, zoom)
          : Math.max(
              1,
              zoom / (view === 'detail' ? 1.9 : view === 'world' || view === 'landscape' ? 1 : 1.5),
            )),
      5,
      view === 'landscape' ? (this.model.farm ? 110 : 90) : 55,
    );
    // A work area is seen from its front, wherever it faces.
    if (view === 'detail' && focus?.[3]?.site) {
      const { facing } = focus[3];
      this.pitch = 0.5;
      this.target[1] = this.ground.height(this.target[0], this.target[2]) + 1.05;
      this.yaw = facing + clearView(this.ground, this.target, facing, this.distance, this.pitch);
    }
    if (view === 'landscape' && this.realm && !focus) this.viewRealm(zoom);
    // The building fills the view beyond the technician; after that the player turns the camera.
    if (this.atLandmark === 'arriving') {
      this.atLandmark = true;
      this.pitch = LANDMARK_VIEW.pitch;
      this.yaw = LANDMARK_VIEW.yaw;
    }
  }
  snapCamera() {
    this.currentTarget = [...this.target];
    this.currentDistance = this.distance;
  }
  resetCamera(view = 'world', focus = null, zoom = 1) {
    if (view === 'community') {
      this.yaw = 0.32;
      this.showCommunity();
      return;
    }
    this.yaw = 0.32;
    this.realmSeen = null;
    this.atLandmark = false;
    this.pitch =
      view === 'sky' ? -0.35 : view === 'landscape' ? 0.58 : view === 'detail' ? 0.62 : 0.73;
    this.setView(view, focus, zoom);
  }
  setFollow(value) {
    this.leaveDevice();
    // Following the technician returns from the observer's sky camera, and from the low view of the
    // landscape.
    if (this.skyView || this.landscapeView) this.pitch = 0.73;
    if (this.atLandmark) this.pitch = Math.max(0.2, this.pitch);
    this.skyView = false;
    this.landscapeView = false;
    this.realmSeen = null;
    this.follow = value;
    this.overview = false;
    if (value) this.distance = 11;
  }
  // Arriving somewhere: close beside the technician (at player, in map units), where the people, the
  // garden and the furniture can be seen. The World view shows the whole town.
  arrive(player) {
    this.setView('world', null);
    this.setFollow(true);
    this.communityView = false;
    this.distance = ARRIVAL.distance;
    this.pitch = ARRIVAL.pitch;
    this.yaw = this.model.mirrored ? -ARRIVAL.yaw : ARRIVAL.yaw;
    this.arrived = true;
    const [x, , z] = toWorld(player);
    this.target = [x, 0.65, z];
    this.snapCamera();
  }
  // Close up to a device, or to the controller ('controller'): the camera goes to it and looks it in
  // the face, until leaveDevice() or any other view. False when it is not in the world.
  inspect(id) {
    const about =
      id === 'controller' ? this.wiring : this.deviceObjects.find((r) => r.device.id === id);
    if (!about) return false;
    const { yaw, pitch, distance, target, follow, overview } = this;
    this.beforeDevice ??= {
      ...{ yaw, pitch, distance, target: [...target], follow, overview },
      communityView: this.communityView,
      landscapeView: this.landscapeView,
      skyView: this.skyView,
    };
    Object.assign(this, {
      communityView: false,
      landscapeView: false,
      skyView: false,
      follow: false,
      overview: false,
      inspecting: id,
    });
    const seen = closeUp(
      this.model,
      about.focus,
      about.mount.facing,
      id === 'controller' ? 1.25 : 1.9,
    );
    this.target = [about.focus[0], about.focus[1] - 0.05, about.focus[2]];
    this.yaw = this.mirrored ? -seen.yaw : seen.yaw;
    // The short way round.
    this.yaw = yaw + Math.atan2(Math.sin(this.yaw - yaw), Math.cos(this.yaw - yaw));
    this.pitch = seen.pitch;
    this.distance = seen.distance;
    return true;
  }
  // Whether someone stands between the camera and the device it is close up to.
  inTheWay({ x, z }) {
    if (!this.inspecting) return false;
    const side = this.mirrored ? -1 : 1,
      way = [Math.sin(this.yaw) * side, Math.cos(this.yaw)],
      from = [x - this.currentTarget[0], z - this.currentTarget[2]],
      along = from[0] * way[0] + from[1] * way[1],
      aside = Math.abs(from[0] * way[1] - from[1] * way[0]);
    return along > 0 && along < this.currentDistance + 0.5 && aside < 0.55;
  }
  // The objects to draw: all of them, but close up not the figures of those in the way. Renderers
  // that draw rigged people would show the figure again for anyone whose character is left out.
  withoutThoseInTheWay() {
    const { model } = this;
    if (!this.inspecting) return model.objects;
    const figures = model.characters
        ? model.characters.map((c) => ({ x: c.x, z: c.z, meshes: c.standIn || [] }))
        : [
            ...model.actors.map((a) => a.parts),
            ...(model.extraPeople || []).map((p) => p.standIn || p.person.meshes),
            ...(model.community ? this.walkers() : []).map((w) => w.standIn),
          ]
            .filter((meshes) => meshes.length)
            .map((meshes) => ({ x: meshes[0].pos[0], z: meshes[0].pos[2], meshes })),
      hidden = new Set(figures.filter((f) => this.inTheWay(f)).flatMap((f) => f.meshes));
    return hidden.size ? model.objects.filter((o) => !hidden.has(o)) : model.objects;
  }
  // Back to where the camera was before the close-up.
  leaveDevice() {
    if (!this.inspecting) return;
    this.inspecting = null;
    Object.assign(this, this.beforeDevice);
    this.beforeDevice = null;
  }
  // The zoom buttons while following the technician: nearer or further, still beside them. False
  // when they are not being followed, or when there is no further to go.
  zoomFollowing(closer) {
    if (!this.follow || (!closer && this.distance >= 40)) return false;
    this.distance = clamp(this.distance * (closer ? 0.8 : 1.25), 5, 55);
    return true;
  }
  findMoon() {
    const moon = this.model.sky?.ephemeris?.moon;
    if (!moon || moon.altitude <= 0) return false;
    this.setView('sky', null, 3);
    this.yaw = (-moon.azimuth * Math.PI) / 180;
    this.pitch = -clamp((moon.altitude * Math.PI) / 180, 0.01, 1.5);
    return true;
  }
  setRegion(id) {
    this.leaveDevice();
    this.indoorArea = null;
    this.atLandmark = false;
    this.drag = null;
    this.matrix = null;
    this.skyLocation = null;
    this.upgradeSignature = null;
    this.lastSimClockMs = undefined;
    this.shownClockMs = undefined;
    this.surfaceTime = 0;
    this.model = buildWorldModel(id);
    this.body.reset();
    this.givingWay.clear();
    this.setLoose();
    prepareWorldMaterials(this.model);
    this.communityView = false;
    this.streetLights = null;
    this.streetLightPools = null;
    this.deviceSignature = '';
    this.deviceObjects = [];
    this.placed.clear();
    this.lastPlayer = null;
  }
  showCommunity() {
    this.setView('world', null);
  }
  returnToProperty() {
    this.indoorArea = null;
    this.asBuilt = false;
  }
  // Goes to work in a building or at a spot in the town, which is shown as it is built.
  focusCommunityArea(name) {
    this.indoorArea = name;
    this.asBuilt = true;
  }
  // Works where the technician walked in, and stops when they walk out again. What they see stays
  // the way round it was.
  workIn(name) {
    this.indoorArea = name;
  }
  leaveArea() {
    this.indoorArea = null;
  }
  // Whether they are still in the room they are working in, or only just out of it.
  stillIn(player) {
    const b = this.nativeAreaBounds(),
      [x, , z] = toWorld(player),
      by = 0.6;
    return !b || (x > b.minX - by && x < b.maxX + by && z > b.minZ - by && z < b.maxZ + by);
  }
  // Whether they can be seen, clear of the picture's edges.
  inPicture(player) {
    if (!this.matrix) return true;
    const [x, , z] = toWorld(player),
      at = this.project([x, (this.body.footing || 0) + 1, z]);
    return (
      at.visible &&
      at.x > this.width * 0.08 &&
      at.x < this.width * 0.92 &&
      at.y > this.height * 0.12 &&
      at.y < this.height * 0.86
    );
  }
  // The camera goes along with them, as it was turned.
  walkAlong() {
    const { distance } = this;
    this.communityView = false;
    if (this.atLandmark) {
      this.atLandmark = false;
      this.pitch = Math.max(0.3, this.pitch);
    }
    this.setFollow(true);
    this.distance = clamp(distance, 7, 14);
    this.arrived = false;
  }
  // Whether the picture is the mirror image of the world as it is built, as some homes are shown.
  // The town's overview and its buildings close up never are.
  get mirrored() {
    return !!this.model.mirrored && !this.communityView && !this.asBuilt;
  }
  nativeAreaBounds() {
    const room = this.model.rooms.find((r) => r[0] === this.indoorArea && r[3]?.community);
    return room ? communityRoomBounds(room) : null;
  }
  atHome(player) {
    const [x, , z] = toWorld(player);
    return atHome(x, z);
  }
  // The room or area of the town the technician is standing in, the smallest where one is inside
  // another; null in the street and at home.
  placeAt(player, margin = 0) {
    const [x, , z] = toWorld(player);
    let place = null,
      least = Infinity;
    for (const room of this.model.rooms) {
      if (!room[3]?.community) continue;
      const b = communityRoomBounds(room),
        size = (b.maxX - b.minX) * (b.maxZ - b.minZ),
        by = room[0] === this.indoorArea ? margin : 0;
      if (x < b.minX - by || x > b.maxX + by || z < b.minZ - by || z > b.maxZ + by) continue;
      if (size < least) {
        place = room[0];
        least = size;
      }
    }
    return place;
  }
  // What the place the technician stands in is called: the room, or the building or ground of the
  // town around it. Null in the street and at home.
  placeName(player) {
    const { origin, sim } = this.model.community || {},
      [x, , z] = toWorld(player);
    return (
      this.placeAt(player) ||
      sim?.map.buildings.find(
        (b) =>
          !['home', 'roads'].includes(b.type) &&
          Math.abs(x - origin.x - b.x) < b.w / 2 &&
          Math.abs(z - origin.z - b.z) < b.d / 2,
      )?.name ||
      null
    );
  }
  // Whether anybody, the technician too, is about at a place in the town.
  someoneAt(name, reach = 4.5) {
    const { community } = this.model,
      area = community.areas.find((a) => a[0] === name);
    if (!area) return false;
    const [x, , z] = toWorld({ x: area[1], y: area[2] }),
      { sim, origin } = community,
      near = (p) => !!p && Math.hypot(p.x + origin.x - x, p.z + origin.z - z) < reach;
    return near(sim.technician) || sim.people.some(near);
  }
  // Where the technician could put down a work area of their own, or null: out in the town, on
  // open, level ground.
  roomForSpot(player) {
    const [x, , z] = toWorld(player);
    if (atHome(x, z) || this.placeAt(player)) return null;
    return spotRoom(this.model, this.ground, x, z);
  }
  addSpot(spot) {
    return addOwnSpot(this.model, spot);
  }
  removeSpot(id) {
    return removeOwnSpot(this.model, id);
  }
  // The town as somewhere to walk about in (walk-ground.js), read again when something solid has
  // been put down or taken away.
  get ground() {
    if (this.terrain?.model !== this.model) this.terrain = new WalkGround(this.model);
    else if (this.terrain.stale) this.terrain.read();
    return this.terrain;
  }
  // How high the floor is at a point: rooms, ramps and the landmark's bridge.
  floorAt(x, z) {
    return Math.max(
      this.model.floorHeight?.(x, z) ??
        (x > -13.1 && x < 1.4 && z > -11 && z < -1
          ? 0.23
          : x > 7.65 && x < 12.15 && z > -9.5 && z < -4.7
            ? 0.21
            : 0),
      drivewayHeight(this.model, x, z),
    );
  }
  // The balls, boxes and cones lying about, drawn with the rest of the world.
  setLoose() {
    this.loose = scatterLoose(this.model, (x, z) => this.floorAt(x, z));
    this.model.objects.push(...this.loose.meshes);
  }
  // Walks the technician for dt seconds the ways asked for (a list of 'up', 'down', 'left' and
  // 'right' as seen on screen; none to let them come to a stop). Returns where they are then.
  steer(player, ways, dt, { reduced = false } = {}) {
    const on = (way) => (ways.includes(way) ? 1 : 0),
      { mirrored } = this,
      ahead = on('down') - on('up'),
      aside = (on('right') - on('left')) * (mirrored ? -1 : 1),
      yaw = mirrored ? -this.yaw : this.yaw;
    return this.body.steer(
      player,
      {
        x: Math.sin(yaw) * ahead + Math.cos(yaw) * aside,
        z: Math.cos(yaw) * ahead - Math.sin(yaw) * aside,
      },
      dt,
      { ground: this.ground, reduced },
    );
  }
  // Whether they are still on the move, whatever keys are held.
  get underWay() {
    return this.body.speed > 0.01;
  }
  jump() {
    return this.body.jump();
  }
  // One step of `amount` map units, without weight.
  move(player, dir, amount) {
    const { mirrored } = this,
      screenDir = mirrored ? (dir === 'left' ? 'right' : dir === 'right' ? 'left' : dir) : dir,
      [x, , z] = toWorld(player),
      bounds = this.nativeAreaBounds?.() || (atHome(x, z) ? undefined : this.ground?.bounds[0]);
    return resolveMove(
      player,
      screenDir,
      amount,
      mirrored ? -this.yaw : this.yaw,
      this.model.colliders,
      bounds,
    );
  }
  // The nearest place to stand to a point: in the room being worked in, at home, or anywhere in town.
  findFree(player) {
    const bounds = this.nativeAreaBounds() || undefined,
      [x, , z] = toWorld(player),
      at = bounds || atHome(x, z) ? findFree(player, this.model.colliders, bounds) : player,
      [ax, , az] = toWorld(at),
      free = this.ground.free(ax, az, 0.23, bounds);
    return !free ? { x: 48, y: 77 } : free[0] === ax && free[1] === az ? at : fromWorld(...free);
  }
  // The building under a click: a ray from the camera through the clicked pixel is tested against
  // each building's solid box and the nearest hit wins. Works at any zoom and at the screen edges,
  // where parts of a building are off screen, and leaves road and footpath space unclickable.
  // From the garden that looks out over the landscape, only the landmark can be clicked.
  pickCommunityBuilding(x, y) {
    if (!(this.communityView || this.landscapeView) || !this.matrix) return null;
    const ray = screenRay(this.matrix, x, y, this.width, this.height);
    if (!ray) return null;
    const { origin, sim } = this.model.community,
      { landmark } = this.model;
    let best = null,
      nearest = Infinity;
    if (landmark) {
      const { min, max } = landmark.box,
        // Far out and turned round, the camera may be inside that space: it is not in the way then.
        within = ray.origin.every((v, i) => v > min[i] && v < max[i]);
      if (!within) nearest = rayBox(ray, min, max);
      if (nearest < Infinity) best = landmark.type;
    }
    for (const b of this.communityView ? sim.map.buildings : []) {
      const height =
          b.height ||
          (b.type === 'parking' ? 0.18 : b.type === 'office' ? 6 : b.type === 'factory' ? 5 : 4),
        cx = origin.x + b.x,
        structure = rayBox(
          ray,
          [cx - b.w / 2, 0, origin.z + b.z - b.d / 2],
          [cx + b.w / 2, height, origin.z + b.z + b.d / 2],
        ),
        parcel = b.lot
          ? rayBox(
              ray,
              [origin.x + b.lot.x - b.lot.w / 2, -0.035, origin.z + b.lot.z - b.lot.d / 2],
              [origin.x + b.lot.x + b.lot.w / 2, 0.025, origin.z + b.lot.z + b.lot.d / 2],
            )
          : Infinity,
        t = Math.min(structure, parcel);
      if (t < nearest) {
        nearest = t;
        best = b.type;
      }
    }
    return best;
  }
  project(p) {
    return this.matrix
      ? projectPoint(this.matrix, p, this.width, this.height)
      : { x: 0, y: 0, visible: false };
  }
  frame(time) {
    if (this.disposed || this.contextLost || this.graphicsSuspended) return;
    // Hidden (another screen, or the Code layout leaves the canvas 0×0): skip drawing and label
    // projection, but keep the loop so the view resumes as soon as it is shown again.
    // The state is read once per frame and shared with render.
    const state = this.getState();
    if (state?.visible === false || !this.canvas.clientWidth || !this.canvas.clientHeight) {
      this.lastTime = time;
      this.frameId = requestAnimationFrame(this.frame);
      return;
    }
    const dt = Math.min(0.05, Math.max(0.001, (time - this.lastTime) / 1000));
    this.lastTime = time;
    try {
      this.render(time / 1000, dt, { ...state, simClockMs: this.steadyClock(state, dt) });
      if (this.renderFailed) {
        this.renderFailed = false;
        this.onRecover?.();
      }
    } catch (e) {
      // Report once per failure streak and keep the loop alive so a transient fault can recover.
      if (!this.renderFailed)
        this.onError?.(
          '3D rendering error: ' +
            e.message +
            '. Retrying automatically; reload the page if the view stays blank.',
        );
      this.renderFailed = true;
    }
    this.frameId = requestAnimationFrame(this.frame);
  }
  syncDevices(state) {
    // Upgrades add colliders, so devices find their spots again when the upgrades change.
    const signature = JSON.stringify([
      this.upgradeSignature,
      state.board,
      state.devices.map((d) => [d.id, d.area, d.pin, d.power, d.ground, d.resistorConnected]),
    ]);
    if (signature === this.deviceSignature) return;
    this.deviceSignature = signature;
    const { model } = this,
      floorAt = (x, z) => this.ground.height(x, z),
      kept = model.objects.filter((o) => !o.device || o.placed);
    model.objects.splice(0, model.objects.length, ...kept);
    this.deviceObjects = [];
    this.wiring = null;
    if (
      this.inspecting &&
      !state.devices.some((d) => d.id === this.inspecting) &&
      !(this.inspecting === 'controller' && state.devices.length)
    )
      this.leaveDevice();
    if (!state.devices.length) return;
    const places = this.devicePlaces(state, floorAt, this.places);
    this.places = places;
    ({ records: this.deviceObjects, wiring: this.wiring } = this.putUp(state, places, floorAt));
  }
  // Puts devices up in the world, with their controller and the cables between them.
  putUp({ devices, board = 'ESP32' }, { spots, mounts }, floorAt) {
    const { model } = this,
      states = wireStates(devices, board),
      records = devices.map((d, i) => {
        const { x, z } = spots[i],
          from = model.objects.length,
          record = buildDevice(model, { device: d, x, z, parts: [] }, mounts[i]);
        record.meshes = model.objects.slice(from);
        record.wires = states[i];
        // What it moves: the home's own things, or those of the place it is at.
        record.atHome = !model.rooms.some((r) => r[0] === d.area && r[3]?.community);
        // At a work area the water comes out of what stands there.
        if (['pump', 'valve', 'valve2'].includes(d.id) && !siteNamed(d.area)) this.addSpray(record);
        return record;
      });
    return {
      records,
      wiring: buildWiring(model, records, states, board, mounts.at(-1), floorAt),
    };
  }
  // The work left standing at other places in the town (game/town-work.js), each with a controller
  // of its own.
  syncPlaced(state) {
    const { model } = this,
      floorAt = (x, z) => this.ground.height(x, z),
      wanted = new Map((state.placed || []).map((work) => [work.place, work]));
    for (const [place, work] of wanted)
      work.signature ??= JSON.stringify([
        work.board,
        work.devices.map((d) => [d.id, d.pin, d.power, d.ground, d.resistorConnected]),
      ]);
    let gone = false;
    for (const [place, set] of this.placed) {
      const work = wanted.get(place);
      if (work && work.signature === set.signature && set.upgrades === this.upgradeSignature) {
        set.work = work;
        continue;
      }
      this.placed.delete(place);
      for (const mesh of set.meshes) mesh.gone = true;
      gone = true;
    }
    if (gone) {
      const kept = model.objects.filter((o) => !o.gone);
      model.objects.splice(0, model.objects.length, ...kept);
    }
    for (const [place, work] of wanted) {
      if (this.placed.has(place)) continue;
      const from = model.objects.length,
        set = this.putUp(
          work,
          this.devicePlaces({ ...work, areas: state.areas }, floorAt, null),
          floorAt,
        );
      set.meshes = model.objects.slice(from);
      for (const mesh of set.meshes) mesh.placed = place;
      this.placed.set(place, {
        ...set,
        work,
        signature: work.signature,
        upgrades: this.upgradeSignature,
      });
    }
  }
  // The town as all its controllers together see it: the devices of every place, with pins that
  // are told apart, and what they are doing.
  townState(state) {
    const placed = state.placed || [];
    if (!placed.length) return state;
    return {
      ...state,
      devices: [...state.devices, ...placed.flatMap((work) => work.shared)],
      outputs: Object.assign({}, state.outputs, ...placed.map((work) => work.sharedOutputs)),
      running: state.running || placed.some((work) => work.running),
      communityMission: state.communityMission || placed.some((work) => work.streets),
    };
  }
  // Where the devices go, and last the controller: a place on the floor for each, and what it hangs
  // on or stands on there. Kept while only the wiring changes, for finding places takes a while.
  devicePlaces(state, floorAt, last) {
    const { model } = this,
      key = JSON.stringify([this.upgradeSignature, state.devices.map((d) => [d.id, d.area])]);
    if (last?.key === key && last.model === model) return last;
    // The controller finds its place last, where most of the devices are.
    const count = (area) => state.devices.filter((d) => d.area === area).length,
      controller = {
        id: 'controller',
        area: state.devices.map((d) => d.area).sort((a, b) => count(b) - count(a))[0],
      },
      all = [...state.devices, controller],
      found = deviceSpots(
        all,
        state.areas,
        model.colliders,
        model.rooms,
        // Not on the driveway, where the car comes.
        (x, z) =>
          atHome(x, z) && ONTO.some(([dx, dz]) => drivewayHeight(model, x + dx, z + dz) > 0),
      ),
      spots = all.map((d) => found.get(d)),
      wants = (d) => (d === controller ? { wants: 'wall', half: 0.28 } : bodyOf(d.id)),
      mounts = mountDevices(
        all.map((d, i) => ({ ...spots[i], ...wants(d) })),
        model,
        floorAt,
      );
    return { key, model, spots, mounts };
  }
  // The water a pump or a valve lets out over the beds, as drops.
  addSpray(record) {
    const { device: d, x, z } = record,
      extra = { device: d.id, devicePin: d.pin },
      home = this.model.community.residences.find((h) => h.building.name === d.area),
      native = this.model.rooms.some((r) => r[0] === d.area && r[3]?.community),
      sprayX = home ? this.model.community.origin.x + home.building.x - 3.8 : x,
      sprayZ = home
        ? this.model.community.origin.z + home.building.z + home.building.d / 2 + 1.3
        : z;
    record.sprayFloor = native ? this.model.floorHeight?.(x, z) || 0 : 0;
    for (let i = 0; i < 18; i++)
      record.parts.push(
        this.model.sphere(
          native ? sprayX + (i % 3) * 0.55 : 6 + (i % 3) * 3.25,
          0.85 + record.sprayFloor,
          native ? sprayZ + Math.floor(i / 3) * 0.12 : 2.2 + Math.floor(i / 3) * 0.8,
          0.038,
          '#8ed2dd',
          { ...extra, droplet: i, opacity: 0, emission: 0.15 },
        ),
      );
  }
  syncUpgrades(state) {
    const ids = state.upgrades || [],
      signature = ids.join(',');
    if (signature === this.upgradeSignature) return;
    this.upgradeSignature = signature;
    const kept = this.model.objects.filter((o) => !o.upgrade);
    this.model.objects.splice(0, this.model.objects.length, ...kept);
    // Installed upgrades are solid; their colliders go with them when they are removed.
    const colliders = this.model.colliders.filter((c) => !c.upgrade);
    this.model.colliders.splice(0, this.model.colliders.length, ...colliders);
    const solid = (x, z, w, d) => this.model.colliders.push({ x, z, w, d, upgrade: true });
    if (ids.includes('solar')) {
      solid(-4, 8.5, 2.2, 1.2);
      this.model.box(-4, 0.4, 8.5, 0.12, 0.8, 0.12, '#7e8c81', { upgrade: true });
      this.model.box(-4, 0.88, 8.5, 2.2, 0.12, 1.25, '#497c9a', {
        rotation: [-0.3, 0, 0],
        upgrade: true,
      });
      for (let i = 0; i < 5; i++)
        this.model.box(-4.8 + i * 0.4, 0.96, 8.5, 0.02, 0.025, 1.22, '#99c9d1', {
          rotation: [-0.3, 0, 0],
          upgrade: true,
        });
    }
    if (ids.includes('battery')) {
      this.model.box(-2.4, 0.35, 8.5, 0.6, 0.65, 0.45, '#94a989', { upgrade: true });
      solid(-2.4, 8.5, 0.6, 0.45);
    }
    if (ids.includes('rainTank')) {
      this.model.cylinder(11.9, 1.08, -3.6, 0.75, 2, '#83acb7', { upgrade: true });
      solid(11.9, -3.6, 1.5, 1.5);
    }
  }
  animate(state, t, dt) {
    // The community sim steps 20 times per simulated second, so a large jump (returning to a
    // quest whose lab clock ran on for hours) is capped rather than replayed and freezing the page.
    const simDelta = Math.min(
      MAX_SIM_STEP,
      state.simClockMs !== undefined
        ? this.lastSimClockMs === undefined
          ? 0
          : Math.max(0, (state.simClockMs - this.lastSimClockMs) / 1000)
        : dt * state.speed,
    );
    this.lastSimClockMs = state.simClockMs;
    // Rebuilt every frame by whatever animates people (judo-characters.js), when the renderer
    // draws rigged characters; otherwise only the stand-in figures are animated.
    this.model.characters = this.renderer.drawsCharacters ? [] : null;
    const town = this.townState(state);
    updateCommunityWorld(this.model, town, simDelta);
    // The technician goes where the player walks them, whether or not the town's clock runs: the
    // time that is theirs never stands still.
    const theirs = Math.min(0.1, Math.max(0, dt || 0));
    if (state.paused) dt = 0;
    const realDt = state.paused ? 0 : theirs;
    if (!state.paused && !state.reduced) this.visualClock += realDt;
    t =
      state.simClockMs !== undefined
        ? state.simClockMs / 1000
        : this.visualClock * (state.speed || 1);
    this.syncUpgrades(state);
    this.syncDevices(state);
    this.syncPlaced(state);
    const { env, outputs, player, reduced, color: toolColor, appearance } = state;
    // Bodies have weight only while time runs, and not with reduced motion.
    const alive = realDt > 0 && !reduced,
      lively = theirs > 0 && !reduced;
    this.step = reduced ? undefined : realDt;
    this.technicianStep = reduced ? undefined : theirs;
    // How many times faster than life the town goes: its people's legs keep up with it.
    this.rush = Math.max(1, state.speed || 1);
    const p = toWorld(player),
      moved = this.lastPlayer
        ? Math.hypot(p[0] - this.lastPlayer[0], p[2] - this.lastPlayer[2])
        : 0;
    if (moved > 0.001) {
      this.goingTo = Math.atan2(p[0] - this.lastPlayer[0], p[2] - this.lastPlayer[2]);
      this.walkPhase += theirs * 14;
    }
    // They come round to the way they are going rather than snapping to it.
    if (this.goingTo !== undefined) {
      const off = this.goingTo - this.heading;
      this.heading +=
        Math.atan2(Math.sin(off), Math.cos(off)) * (lively ? 1 - Math.exp(-theirs * 13) : 1);
    }
    const height = this.body.rise(this.body.stand(this.ground, p[0], p[2]), theirs, moved, !lively),
      who = { x: p[0], y: height, z: p[2], r: 0.27, vx: 0, vz: 0 };
    if (alive && moved < 1) {
      who.vx = this.lastPlayer ? (p[0] - this.lastPlayer[0]) / realDt : 0;
      who.vz = this.lastPlayer ? (p[2] - this.lastPlayer[2]) / realDt : 0;
    }
    this.who = who;
    // Drivers see them on the road (community-sim.js), the next time the traffic moves on.
    const { sim: streets, origin: middle } = this.model.community;
    streets.technician = { x: p[0] - middle.x, z: p[2] - middle.z };
    const { hit, landed } = this.body.events();
    this.lastPlayer = [...p];
    const motion = env.motion && !reduced;
    // Local names for Maya, Alex and Sam, which decide who plays them.
    const names = locationById(state.locationId)?.names || {};
    for (const actor of this.model.actors) {
      let ax = actor.x,
        az = actor.z,
        angle = actor.heading ?? 0,
        phase = 0,
        routine = null;
      if (actor.id === 'player') {
        ax = p[0];
        az = p[2];
        angle = this.heading;
        phase = moved > 0.001 ? this.walkPhase : 0;
      } else if (state.talkingNpc === actor.id) {
        // A resident stops walking and turns towards the technician during chat.
        if (!actor.talkPosition) {
          const body = actor.parts.find((p) => p.local[1] === 0.8) || actor.parts[0];
          actor.talkPosition = this.matrix ? [body.pos[0], body.pos[2]] : [actor.x, actor.z];
        }
        [ax, az] = actor.talkPosition;
        angle = Math.atan2(p[0] - ax, p[2] - az);
      } else if (actor.present) {
        // A household member visiting the technician walks over, then stands facing them.
        if (actor.walkTo) {
          angle = Math.atan2(actor.walkTo[0] - ax, actor.walkTo[1] - az);
          phase = reduced ? 0 : t * 8;
        } else angle = Math.atan2(p[0] - ax, p[2] - az);
      } else if (state.routine?.actors?.[actor.id]) {
        const target = state.routine.actors[actor.id],
          // How briskly they walk over: the Character Editor's speed for them, if set.
          pace = settingsFor(actor.id).speed;
        actor.x +=
          (target[0] - actor.x) *
          (reduced ? 1 : Math.min(1, dt * Math.max(1, state.speed) * 0.8 * pace));
        actor.z +=
          (target[1] - actor.z) *
          (reduced ? 1 : Math.min(1, dt * Math.max(1, state.speed) * 0.8 * pace));
        ax = actor.x;
        az = actor.z;
        phase = reduced ? 0 : t * 8;
      } else if ((routine = routineFor(actor.id, state.locationId))) {
        // A routine from the Character Editor: walking stop to stop, then staying a while.
        const pose = routinePose(routine, reduced ? 0 : t, settingsFor(actor.id).speed);
        actor.x = ax = pose.x;
        actor.z = az = pose.z;
        angle = pose.angle;
        phase = pose.walking && !reduced ? t * 8 : 0;
        actor.routineClip = pose.clip;
        actor.routineWalking = pose.walking;
      } else if (actor.id === 'Maya' && motion) {
        // Maya strolls round the garden, as briskly as her set speed.
        const w = t * 0.8 * settingsFor('Maya').speed;
        ax = -4.3 + Math.sin(w) * 1.1;
        az = 0.5 + Math.cos(w) * 0.6;
        angle = Math.atan2(Math.cos(w), -Math.sin(w));
        phase = t * 9;
      }
      if (state.talkingNpc !== actor.id) delete actor.talkPosition;
      if (
        actor.id === 'Maya' &&
        !motion &&
        env.motion &&
        !actor.present &&
        state.talkingNpc !== actor.id &&
        !state.routine?.actors?.[actor.id]
      ) {
        ax = -4.3;
        az = 0.5;
      }
      // People the technician walks into step aside.
      let bump = null;
      if (actor.id !== 'player' && !actor.judoka && alive)
        ({ x: ax, z: az, bump } = this.makeWay(actor.id, ax, az));
      const floor =
        actor.id === 'player' ? height : this.footing(actor, ax, az, this.floorAt(ax, az));
      const skin = appearance === '👩🏽‍🔧' ? '#b78968' : appearance === '👨🏻‍🔧' ? '#e0b992' : '#cba885';
      // The household is only seen when visiting the technician or talking to them.
      const away = isHousehold(actor.id) && !actor.present && state.talkingNpc !== actor.id;
      if (this.model.characters && !actor.judoka && !away)
        this.model.characters.push({
          ...this.residentCharacter(
            actor,
            ax,
            az,
            angle,
            floor,
            t,
            actor.id === 'player' ? theirs : realDt,
            names,
            state,
          ),
          ...(bump && { knock: [bump.x, bump.z] }),
          ...(actor.id === 'player' && {
            airborne: this.body.airborne,
            step: this.technicianStep,
            ...(hit && { knock: [-hit.x * 0.75, -hit.z * 0.75] }),
            ...(landed > 0.8 && { landed }),
          }),
        });
      for (const part of actor.parts) {
        part.baseOpacity ??= part.opacity ?? 1;
        part.opacity = away ? 0 : part.baseOpacity;
        let [lx, ly, lz] = part.local,
          limb = phase ? Math.sin(phase) * 0.32 * (part.side || 1) : 0;
        if (state.talkingNpc === actor.id && part.limb === 'arm' && part.side === -1 && !reduced)
          limb = 0.18 + Math.sin(this.visualClock * 2.8) * 0.16;
        if (part.limb) {
          lz += limb * (part.limb === 'arm' ? -1 : 1);
          ly += Math.abs(limb) * 0.15;
        }
        part.pos = [
          ax + Math.cos(angle) * lx + Math.sin(angle) * lz,
          ly + floor,
          -Math.sin(angle) * lx + Math.cos(angle) * lz + az,
        ];
        part.rotation = [part.limb ? limb * 0.3 : 0, angle, 0];
        if (actor.id === 'player') {
          if (part.local[1] === 0.8 || part.limb === 'arm') part.color = toolColor;
          if (part.shape === 'sphere' && part.local[1] === 1.27) part.color = skin;
        }
      }
    }
    if (this.model.characters)
      for (const person of this.model.extraPeople || []) {
        const character = this.extraCharacter(person, t, realDt, reduced);
        if (character) this.model.characters.push(character);
      }
    if (this.model.characters && this.model.community)
      for (const walker of this.walkers()) {
        const character = this.extraCharacter(walker, t, realDt, reduced);
        if (character) this.model.characters.push(character);
      }
    if (alive)
      this.loose.update(realDt, [
        who,
        // Residents and devices stand in the way of a ball, but do not kick it.
        ...this.model.actors
          .filter(
            (a) => a.id !== 'player' && Math.abs(a.x - p[0]) < 14 && Math.abs(a.z - p[2]) < 14,
          )
          .map((a) => ({ x: a.x, y: this.floorAt(a.x, a.z), z: a.z, r: 0.22, push: false })),
        ...this.deviceObjects
          .filter((d) => ['floor', 'post', 'mast', 'pot'].includes(d.mount.kind))
          .map((d) => ({ x: d.x, y: 0, z: d.z, r: 0.17, push: false })),
      ]);
    if (!reduced) this.fanAngle += (state.paused ? 0 : simDelta) * 10;
    let gate = 0,
      blinds = 0;
    this.breezes = [];
    // The devices on the bench, and those of the work left standing at other places.
    const states = [],
      sets = [
        {
          records: this.deviceObjects,
          wiring: this.wiring,
          work: { outputs, scales: state.outputScales, running: state.running },
        },
        ...this.placed.values(),
      ];
    for (const { records, wiring, work } of sets) {
      const readings = { ...env, ...work.env },
        stateOf = (d) => deviceState(d, work.outputs, readings, work.scales);
      for (const record of records) {
        const d = record.device,
          s = stateOf(d);
        states.push({ device: d, state: s, env: readings });
        const live = !!record.wires?.ok;
        glow(record.face, s.on ? 0.9 : live ? 0.45 : 0, s.on ? '#ffb23a' : '#5fd38a', '#59646a');
        for (const update of record.updates)
          update({
            s,
            env: readings,
            t: this.visualClock,
            dt: state.paused ? 0 : realDt,
            live,
            reduced,
            sensing: true,
            fanAngle: this.fanAngle,
            colour: d.id === 'rgb' ? toolColor : null,
          });
        for (const part of record.parts)
          if (part.droplet !== undefined) {
            const cycle = reduced ? 0.5 : (t * 1.7 + part.droplet * 0.13) % 1;
            part.pos[1] = record.sprayFloor + 0.55 + Math.sin(cycle * Math.PI) * 0.7;
            part.opacity = s.flow ? 0.75 : 0;
          }
        // The home's own gate and blinds, not those of a place in the town.
        if (d.id === 'gate' && record.atHome) gate = s.angle;
        if (d.id === 'servo' && record.atHome) blinds = s.angle;
        if (BLOWERS.includes(d.id) && s.on)
          this.breezes.push({ pos: record.focus, level: s.brightness * (d.id === 'ac' ? 0.6 : 1) });
      }
      wiring?.update({
        t: this.visualClock,
        dt: state.paused ? 0 : realDt,
        reduced,
        running: !!work.running,
        isOn: (record) => stateOf(record.device).on,
      });
    }
    updateLandmarkCourt(
      this.model,
      landmarkLevels(this.model, states, (d) => states.find((r) => r.device === d).state),
      state.paused ? 0 : realDt,
      this.visualClock,
      reduced,
    );
    updateIotSites(this.model, states, {
      env,
      t: this.visualClock,
      dt: state.paused ? 0 : realDt,
      reduced,
      dark: (env.light ?? 70) < STREET_LIGHT_LEVEL,
      colour: toolColor,
      progress: state.placeProgress,
    });
    const passage = this.model.community.sim.people.some(
      (person) =>
        Math.abs(person.x + this.model.community.origin.x) < 2 &&
        person.z + this.model.community.origin.z > 7.5 &&
        person.z + this.model.community.origin.z < 16,
    );
    const vehiclePassage = this.model.community.sim.vehicles.some(
      (vehicle) =>
        Math.abs(vehicle.x + this.model.community.origin.x) < 2 &&
        vehicle.z + this.model.community.origin.z > 7 &&
        vehicle.z + this.model.community.origin.z < 17,
    );
    if (passage || vehiclePassage) gate = Math.max(gate, Math.PI / 2); // Walking residents can open the existing entrance gate.
    // The technician pushes it open as they come up to it.
    const { gateCollider } = this.model.dynamic,
      atGate = Math.abs(p[0] - gateCollider.x) < 2 && Math.abs(p[2] - gateCollider.z) < 2.1;
    this.gatePushed = reduced
      ? +atGate
      : clamp((this.gatePushed || 0) + (atGate ? 3.4 : -1.6) * realDt, 0, 1);
    gate = Math.max(gate, (this.gatePushed ** 2 * (3 - 2 * this.gatePushed) * Math.PI) / 2);
    const target = this.deviceObjects.some(
      ({ device: d, atHome }) => atHome && d.id === 'led' && (outputs[d.pin] || 0) > 0,
    );
    for (const lamp of this.model.lamps) {
      lamp.color = target ? '#ffe4a0' : '#c9bf9c';
      lamp.emission = target ? 1 : 0;
    }
    const tank = this.model.dynamic.tankGauge,
      level = Math.max(0.025, (env.tank / 100) * 1.56);
    tank.size[1] = level;
    tank.pos[1] = 0.26 + level / 2;
    const water = this.model.dynamic.tankWater;
    water.size[1] = level;
    water.pos[1] = 0.3 + level / 2;
    this.results.update(this.model, env.soil ?? 50, state.paused ? 0 : realDt, reduced);
    for (const appliance of this.model.objects.filter((o) => o.appliance)) {
      appliance.emission = env.appliance ? 0.6 : 0;
      appliance.color = env.appliance ? '#d49e68' : '#4d6056';
    }
    // The sky view's eye-level camera sits under the roof, so it always looks through the cutaway.
    const roofsShown = !!state.roofsVisible && !this.skyView;
    this.roofsShown = roofsShown;
    // With detailed graphics only the building being looked at, or in the way, is opened.
    const { sim, origin } = this.model.community || {};
    this.openRoofs =
      roofsShown || !sim || !this.renderer.detailed || this.communityView || !this.eye
        ? null
        : openBuildings(sim.map.buildings, origin, this.eye, this.focus, p);
    for (const roof of this.model.roofs || []) {
      if (this.openRoofs && roof.over === undefined)
        roof.over = sim.map.buildings.find(
          (b) =>
            Math.abs(roof.pos[0] - b.x - origin.x) < b.w / 2 + 0.5 &&
            Math.abs(roof.pos[2] - b.z - origin.z) < b.d / 2 + 0.5,
        );
      const shut = roofsShown || (roof.over && this.openRoofs && !this.openRoofs.has(roof.over));
      // The detailed look leaves nothing of an open roof; the plainer ones leave a ghost of the home's.
      const gone = roof.community || this.renderer.detailed;
      roof.opacity = shut ? 1 : (roof.cutawayOpacity ?? (gone ? 0 : 0.17));
    }
    if (this.model.pondWater) this.model.pondWater.pos[1] = 0.17 + ((env.pond ?? 60) / 100) * 0.2;
    for (const item of this.model.windObjects || []) {
      item.mesh.pos[0] =
        item.base[0] +
        (reduced ? 0 : Math.sin(t * 1.2 + item.base[2]) * 0.12 * Math.min(2, (env.wind || 0) / 20));
    }
    // Day and night: sun, moon and stars, clouds that darken, and windows that glow at night.
    const daylight = clamp((env.light ?? 70) / 65, 0, 1),
      effects = weatherEffects(env),
      rainLevel = clamp(env.rain || 0, 0, 100);
    this.haze = effects.fog ? 1 : 0;
    this.flash = lightningFlash({ ...env, thunder: effects.thunder }, this.visualClock, reduced);
    const skyDistance = this.model.skyDistance || 0;
    const skyYaw = this.model.mirrored ? -this.yaw : this.yaw;
    updateClouds(this.model.clouds || [], env, t, reduced, skyYaw, daylight, skyDistance);
    // Clouds are a low band around the home's horizon; seen from high above the community they
    // would sit on the ground among the buildings, so the overview leaves them out.
    const cloudsHidden = this.communityView;
    // Clouds light up from inside during a lightning flash.
    for (const cloud of this.model.clouds || [])
      for (const { mesh } of cloud.puffs) {
        mesh.emission = this.flash * 0.7;
        if (cloudsHidden) mesh.opacity = 0;
      }
    // Accurate celestial positions depend on the observer and an explicit clock.
    this.skyLocation ??= locationById(state.locationId) || DEFAULT_OBSERVER;
    const date = skyTime(
      {
        mode: state.skyMode || 'live',
        date: state.skyDate,
        startHour: state.skyStartHour ?? 8,
        elapsedMs: state.simClockMs || 0,
      },
      this.skyLocation,
    );
    // Placement is refreshed in render once the current camera position is known.
    this.skyContext = { date, location: this.skyLocation };
    // Farm animals roam and graze in real time; windmills turn with the wind.
    updateLandscape(this.model, env, realDt, reduced || state.paused);
    // The hen house and the feed station are the home's: a gate or a motor in the town is not theirs.
    updateFarm(
      this.model,
      this.deviceObjects.filter((r) => r.atHome).map((r) => r.device),
      outputs,
      env,
      this.visualClock,
      reduced,
    );
    if (!state.paused) updateAnimals(this.model.animals, this.visualClock, realDt, reduced);
    for (const mill of this.model.windmills || []) {
      if (!reduced) mill.angle += realDt * (0.6 + Math.min(4, (env.wind || 0) / 12));
      mill.blades.forEach((blade, i) => {
        const a = mill.angle + (i / mill.blades.length) * Math.PI * 2;
        blade.pos[0] = mill.hub[0] + Math.cos(a) * 0.65;
        blade.pos[1] = mill.hub[1] + Math.sin(a) * 0.65;
        blade.pos[2] = mill.hub[2];
        blade.rotation[2] = a - Math.PI / 2;
      });
    }
    // Street lights come on after dusk.
    // The same light level as the town's street lamps (community-world.js).
    this.streetLights ??= this.model.objects.filter((o) => o.streetLight);
    this.streetLightPools ??= this.model.objects.filter((o) => o.streetLightPool && !o.community);
    const streetLampsOn = (env.light ?? 70) < STREET_LIGHT_LEVEL;
    for (const light of this.streetLights) light.emission = streetLampsOn ? 1 : 0;
    for (const pool of this.streetLightPools) pool.opacity = streetLampsOn ? pool.poolOpacity : 0;
    for (const pane of this.model.windows || []) {
      const lit = daylight < 0.35;
      pane.color = lit ? '#ffd98a' : '#8abec5';
      pane.emission = lit ? 0.75 : 0;
      // The house front's own windows go with it while the rooms are open.
      pane.opacity = pane.facadePane && !pane.opacity ? 0 : lit ? 0.95 : 0.68;
    }
    if (this.model.wetSurface) {
      // Snow lies as a light covering; otherwise wet ground darkens slightly.
      this.model.wetSurface.color = effects.snow ? '#f1f5f8' : '#6c9296';
      this.model.wetSurface.opacity = effects.snow
        ? 0.3 + Math.min(0.2, rainLevel / 200)
        : (env.wetness || 0) * 0.13;
    }
    // Rain and snow: heavier precipitation shows more drops, wind slants them, and at freezing
    // temperatures (or a snow weather code) drops become slowly drifting flakes.
    const shown =
        rainLevel > 0 ? Math.ceil(this.model.rain.length * Math.min(1, 0.2 + rainLevel / 50)) : 0,
      shear = Math.min(1.2, (env.wind || 0) / 40),
      night = 1 - daylight;
    for (let i = 0; i < this.model.rain.length; i++) {
      const drop = this.model.rain[i];
      drop.base ??= [...drop.pos];
      const falling = i < shown;
      if (effects.snow) {
        const fall = reduced ? 0.5 : ((((i * 0.47 - t * 0.9) % 5) + 5) % 5) / 5;
        drop.size[0] = drop.size[1] = drop.size[2] = 0.15;
        drop.color = '#f4f7fb';
        drop.rotation[2] = 0;
        drop.pos[1] = 1 + fall * 5;
        drop.pos[0] =
          drop.base[0] + (reduced ? 0 : Math.sin(t * 1.3 + i) * 0.25) + (1 - fall) * shear * 1.5;
        drop.opacity = falling ? 0.9 : 0;
        drop.emission = night * 0.5 + (this.flash || 0) * 0.5;
      } else {
        const fall = reduced ? 0.3 : ((((i * 0.47 - t * 6) % 5) + 5) % 5) / 5;
        drop.size[0] = drop.size[2] = 0.04;
        drop.size[1] = 0.55;
        // Blue-grey streaks by day; at night rain catches the light against the dark sky.
        drop.color = daylight < 0.5 ? '#c9dcf2' : '#6f93ad';
        drop.rotation[2] = -shear * 0.5;
        drop.pos[1] = 1 + fall * 5;
        drop.pos[0] = drop.base[0] + (1 - fall) * shear * 1.2;
        drop.opacity = falling ? 0.45 + rainLevel / 250 + night * 0.15 : 0;
        drop.emission = night * 0.45 + (this.flash || 0) * 0.5;
      }
    }
    const door = this.model.dynamic.gate;
    door.pos = [
      door.anchor[0] + Math.cos(gate) * 0.75,
      door.baseHeight ?? 0.68,
      door.anchor[2] + Math.sin(gate) * 0.75,
    ];
    door.rotation[1] = -gate;
    const mate = this.model.dynamic.gateRight;
    mate.pos = [
      mate.anchor[0] - Math.cos(gate) * 0.75,
      mate.baseHeight ?? 0.68,
      mate.anchor[2] + Math.sin(gate) * 0.75,
    ];
    mate.rotation[1] = gate;
    this.model.dynamic.gateCollider.disabled = gate > 0.3;
    // Turning the servo lowers the blind, which is what shades and cools the room.
    this.model.dynamic.blinds.size[1] = Math.max(0.1, 0.83 * (blinds / Math.PI));
    const garageDoor = this.model.dynamic.garageDoor;
    const garageFloor =
      this.model.floorHeight?.(garageDoor.pos[0], garageDoor.pos[2] - 0.05) ?? 0.23;
    const garageVehicle = this.model.community.sim.vehicles.some(
      (vehicle) =>
        Math.abs(vehicle.x + this.model.community.origin.x - garageDoor.pos[0]) < 2 &&
        vehicle.z + this.model.community.origin.z > garageDoor.pos[2] - 5 &&
        vehicle.z + this.model.community.origin.z < garageDoor.pos[2] + 5,
    );
    const lifted = !!(env.door || garageVehicle);
    garageDoor.pos[1] = (lifted ? 2.2 : 0.38) + garageFloor - 0.23;
    updateHouse(
      this.model,
      [[p[0], p[2]], ...this.model.actors.filter((a) => a.id !== 'player').map((a) => [a.x, a.z])],
      { lifted, dt: realDt, still: reduced },
    );
  }
  // Who plays someone, what they wear and how they look: as they are cast (townsfolk.js), with
  // whatever the Character Editor has set for them laid over it.
  lookOf(id, name, set, { woman, child, technician } = {}) {
    const model = knownModel(set.model) ? set.model : undefined,
      key = [id, name, model, woman, child, technician].join('|');
    this.casting ??= new Map();
    let cast = this.casting.get(key);
    if (!cast) {
      if (id === 'player') {
        const look = technicianLook(technician),
          plays = model || look.model;
        cast = { ...look, model: plays, outfit: wornBy(plays, look.outfit) };
      } else cast = castingFor(id, name, { woman, child, model });
      this.casting.set(key, cast);
    }
    return {
      model: cast.model,
      outfit: dressed(cast.outfit, set.outfit),
      appearance: { ...cast.appearance, ...set.appearance },
    };
  }
  // Where someone stands once the technician has passed: { x, z, bump } (technician-body.js).
  makeWay(key, x, z) {
    return this.givingWay.place(key, x, z, this.step, this.who, this.model.colliders);
  }
  // A background person (model.extraPeople) as a rigged character where their figure is (or
  // where entry.place() says, for the swimmers' own rig). entry.clip: an activity looped on the
  // spot; onTheSpot: walking on a machine; otherwise entry.moving while they move, at the pace
  // they move, and entry.still (or a function choosing it) while they do not.
  // The people out walking in the town, as entries for extraCharacter: each keeps one body and one
  // set of clothes from their door to where they are going.
  walkers() {
    const { sim, origin, people } = this.model.community;
    if (this.walkersOf !== sim) {
      this.walkersOf = sim;
      this.walking = new Map();
    }
    const here = new Set(sim.people);
    for (const p of this.walking.keys()) if (!here.has(p)) this.walking.delete(p);
    return sim.people.map((p, i) => {
      let entry = this.walking.get(p);
      if (!entry) {
        const taken = new Set([...this.walking.values()].map((e) => e.slot));
        let slot = 0;
        while (taken.has(slot)) slot++;
        entry = { slot, key: 'walker:' + slot, woman: slot % 2 === 1 };
        entry.angle = p.angle;
        entry.place = () => {
          const at = sim.drawnAt(p),
            turn = Math.atan2(Math.sin(at.angle - entry.angle), Math.cos(at.angle - entry.angle)),
            x = origin.x + at.x,
            z = origin.z + at.z,
            under = this.footing(entry, x, z, entry.height ?? 0.19);
          entry.angle += turn * 0.16;
          // Up and down kerbs and ramps, over a few frames.
          entry.height = (entry.height ?? under) + (under - (entry.height ?? under)) * 0.2;
          return { x, y: entry.height, z, angle: entry.angle };
        };
        this.walking.set(p, entry);
      }
      entry.standIn = Object.values(people[i] || {});
      return entry;
    });
  }
  // How much of the way someone has come since the last frame they walked: no faster than `most`
  // (m/s) in the dt seconds that went by for them, and none of it when they are suddenly elsewhere.
  stepped(moved, most, dt) {
    return moved < this.rush ? Math.min(moved, most * dt) : 0;
  }
  // Whether somebody's steps can be drawn longer or shorter than their clip's.
  stretches({ x, y, z }) {
    const { eye } = this;
    return (
      this.step !== undefined && (!eye || Math.hypot(x - eye[0], y - eye[1], z - eye[2]) < PHYSICAL)
    );
  }
  // How high the ground is under somebody who stands or walks at a point, their feet at about y.
  footing(who, x, z, y) {
    const { ground } = this,
      last = who.footing;
    if (last?.ground !== ground || last.x !== x || last.z !== z) {
      const under = ground.height(x, z, y);
      who.footing = { ground, x, z, y: Math.abs(under - y) < 0.2 ? under : y };
    }
    return who.footing.y;
  }
  extraCharacter(entry, t, dt, reduced) {
    const { key, person, woman } = entry,
      standIn = entry.standIn || person.meshes;
    if (standIn.every((m) => m.opacity === 0)) return null;
    const at = entry.place
      ? { ...entry.place() }
      : {
          x: person.origin.x + person.x,
          // Feet on whatever the figure stands on (the pavement, a machine's pedals).
          y: Math.min(...person.legs.map((l) => l.shoe.pos[1])) - 0.05,
          z: person.origin.z + person.z,
          angle: Math.PI / 2 - person.torso.rotation[1],
        };
    const moved = entry.lastAt ? Math.hypot(at.x - entry.lastAt[0], at.z - entry.lastAt[1]) : 0;
    entry.lastAt = [at.x, at.z];
    // Hand-set clips, clip speed, model and clothes from the Character Editor (character-settings.js).
    const set = settingsFor(key),
      look = this.lookOf(key, '', set, { woman, child: !!entry.child });
    const loop = (name) => {
      name = knownClip(name);
      return { name, time: reduced ? 0 : (t * set.rate + key.length) % CLIPS[name].duration };
    };
    // Someone who only stands about does it at life's own pace, however fast the clock goes.
    const calm = this.visualClock,
      own = set.idle ?? (typeof entry.still === 'function' ? entry.still() : entry.still),
      // Stood with nothing to do: easing from one way of standing into another.
      still =
        !own || own === 'Idle'
          ? reduced
            ? loop('Idle')
            : standing(key, calm * set.rate, key.startsWith('bus:') ? 'waiting' : 'easy')
          : loop(own),
      activity = set.activity ?? entry.clip,
      walk = walkOf(key, woman, set),
      // Stood or walking, with their feet on the floor: someone who can be walked into.
      afoot = !activity && !entry.onTheSpot && !entry.hipsAt && !entry.follows,
      // A body has no weight in a town that rushes by.
      physical = afoot && this.rush === 1;
    // Feet on the ground there is. (Players jump, and children climb and slide.)
    if (afoot && !entry.place && !LEAPING.test(key)) at.y = this.footing(entry, at.x, at.z, at.y);
    let bump = null;
    if (physical && this.step && this.who && Math.abs(at.y - this.who.y) < 1)
      ({ x: at.x, z: at.z, bump } = this.makeWay(key, at.x, at.z));
    entry.gait ??= new Gait();
    let clips,
      reach = 1,
      pace = 0,
      planted;
    // Reduced motion holds everyone still, but nobody glides: whoever goes somewhere walks there.
    if (reduced && !afoot)
      clips = [{ ...(activity && !entry.place ? loop('Idle') : still), weight: 1 }];
    else if (activity) clips = [{ ...loop(activity), weight: 1 }];
    // On a machine they walk at its pace.
    else
      ({ clips, reach, pace, planted } = movingClips(
        entry.gait,
        still,
        loop,
        { walk, run: (entry.moving === 'Jogging' || entry.child) && !set.walk ? 'Jogging' : null },
        entry.onTheSpot ? 0.9 * dt : this.stepped(moved, 7, dt * this.rush),
        entry.onTheSpot ? dt : dt * this.rush,
        legsFor(look),
        physical && this.stretches(at),
      ));
    return {
      key,
      model: look.model,
      outfit: look.outfit,
      appearance: look.appearance,
      ...at,
      clips,
      standIn,
      physical,
      reach,
      planted,
      settled: afoot && pace < 0.05 && (!own || own === 'Idle' || own === 'Talking'),
      ...(bump && { knock: [bump.x, bump.z] }),
      ...(entry.child && { child: true, scale: entry.child }),
      ...(entry.follows && { follow: person }),
      ...(entry.hipsAt && { hipsAt: entry.hipsAt() }),
    };
  }
  // A resident as a rigged character (see three-characters.js), with their jointed actor as the
  // stand-in: walking at the pace they move (blended into standing as they slow), otherwise
  // standing, facing where the actor faces.
  residentCharacter(actor, x, z, heading, floor, t, dt, names, state) {
    const moved = actor.lastAt ? Math.hypot(x - actor.lastAt[0], z - actor.lastAt[1]) : 0;
    actor.lastAt = [x, z];
    const technician = actor.id === 'player',
      set = settingsFor(actor.id);
    const name = actor.name || names[actor.id] || actor.id,
      look = this.lookOf(actor.id, name, set, { technician: technician && state.appearance }),
      // The technician walks as whoever plays them does.
      woman = technician ? isWomansBody(look.model) : isWoman(actor.id, name),
      walk = walkOf(actor.id, woman, set),
      loop = (name) => ({
        name,
        time: state.reduced ? 0 : (t * set.rate) % CLIPS[name].duration,
      }),
      // Someone in conversation talks with their hands while it is their turn, and nods while it is
      // not; reduced motion holds everyone still.
      inChat = technician ? !!state.talkingNpc : state.talkingNpc === actor.id,
      speaking =
        inChat &&
        (state.speaking === undefined
          ? !technician
          : state.speaking === (technician ? 'player' : 'npc')),
      // A routine's stop plays its own clip; a hand-set activity replaces standing and walking alike.
      own = actor.routineClip || set.activity || set.idle,
      idle = inChat
        ? loop(
            speaking
              ? technician
                ? 'TalkingAsk'
                : 'Talking'
              : state.speaking
                ? 'Listening'
                : 'Idle',
          )
        : own
          ? loop(knownClip(own))
          : state.reduced
            ? loop('Idle')
            : standing(actor.id, this.visualClock * set.rate, technician ? 'laden' : 'easy');
    actor.gait ??= new Gait();
    // What the town's clock moves goes as fast as it does; the technician and their visitors do not.
    const rush = technician || actor.present || state.talkingNpc === actor.id ? 1 : this.rush;
    // Feet keep pace with the ground: residents up to a brisk walk (or as fast as their set speed),
    // the technician up to a run. A jump (a visit, a new routine spot) is not walking.
    const moving = movingClips(
        actor.gait,
        idle,
        loop,
        { walk, run: technician && !set.walk ? 'Jogging' : null },
        this.stepped(moved, technician ? 6 : 1.6 * set.speed, dt * rush),
        dt * rush,
        legsFor(look) * (technician ? 1.15 : 1),
        rush === 1 && this.stretches({ x, y: floor, z }),
      ),
      stays = set.activity && !actor.routineWalking,
      pace = stays ? 0 : moving.pace;
    return {
      key: actor.id,
      model: look.model,
      x,
      y: floor,
      // The technician carries their toolbox, in the colour chosen in the settings, and is drawn a
      // little larger than the residents so the player finds them at a glance.
      carry: technician ? state.color : undefined,
      scale: technician ? 1.15 : 1,
      // Work wear and gear for the technician; everyone else in their own clothes.
      outfit: look.outfit,
      // They are dressed again when this changes.
      dress: technician ? state.appearance : undefined,
      appearance: look.appearance,
      physical: !set.activity && rush === 1,
      reach: moving.reach,
      planted: moving.planted,
      settled: !set.activity && !actor.routineClip && !inChat && pace < 0.05,
      mood: { speaking },
      z,
      // Actors face (sin, cos) of their heading; characters face (cos, sin) of their angle.
      angle: Math.atan2(Math.cos(heading), Math.sin(heading)),
      clips: stays ? [{ ...idle, weight: 1 }] : moving.clips,
      standIn: actor.parts,
    };
  }
  // Plays someone's reaction to a trigger (see character-reactions.js): 'chat', 'thanks', 'fail'.
  reactTo(id, trigger) {
    this.company.feel(id, trigger, this.visualClock);
    return this.reactions.fire(id, trigger, this.visualClock);
  }
  // Lays this frame's reactions over the characters: to the technician coming near, to the
  // weather, and to whatever reactTo() started. Reduced motion keeps everyone as they are.
  react(state) {
    const characters = this.model.characters;
    if (!characters?.length || state.reduced) return;
    const technician = characters.find((c) => c.key === 'player'),
      player = technician ? { x: technician.x, z: technician.z } : null,
      conditions = conditionsFrom(state.env);
    this.company.gather(characters, this.visualClock, this.step || 0, state.talkingNpc);
    for (const character of characters)
      this.reactions.apply(character, this.visualClock, { player, conditions });
    if (technician) this.notice(characters, technician, state);
  }
  // Heads turn: people look at the technician when they come by (and are glad to see them), and the
  // technician at whoever they are talking to or standing by, and otherwise, once they have stood a
  // moment, at their tablet.
  notice(characters, technician, state) {
    const face = faceOf;
    let nearest = null,
      near = 2.6;
    for (const c of characters) {
      if (c === technician || !c.physical) continue;
      const d = Math.hypot(c.x - technician.x, c.z - technician.z);
      if (d > NOTICE || Math.abs(c.y - technician.y) > 1.5) continue;
      // Deep in talk with each other, they look round only for someone right beside them.
      if (!c.company || d < 1.5) c.look = face(technician);
      c.mood = { warm: 0.55, ...this.company.mood(c.key, this.visualClock), ...c.mood };
      if (d < near || c.key === state.talkingNpc) {
        nearest = c;
        near = c.key === state.talkingNpc ? 0 : d;
      }
    }
    this.stood = this.body.speed > 0.1 ? 0 : (this.stood || 0) + (this.technicianStep || 0);
    // Once they have stood a moment they bring their tablet up. Under way, or talking, they have it
    // at their side.
    technician.holds = this.stood > STOOD && !this.body.airborne && !state.talkingNpc;
    if (nearest) {
      technician.look = face(nearest);
      technician.mood = { warm: 0.4, ...technician.mood };
    } else if (this.stood > STOOD + 0.4) technician.reads = true;
  }
  // Works out what this frame shows (camera, sun, fog, the nearest lamps and shadow casters) and
  // has the renderer draw it.
  // The game's clock moves on in ticks, a few a second. What is drawn follows it at an even pace,
  // no more than a tick or so behind, so that traffic, people and machines move smoothly.
  steadyClock({ simClockMs: now, speed = 1, paused }, dt) {
    if (now === undefined) return now;
    const behind = now - (this.shownClockMs ?? now);
    if (behind < 0 || behind > TICK_MS * 8 * Math.max(1, speed) || paused) this.shownClockMs = now;
    else {
      const ticks = behind / (TICK_MS * Math.max(1, speed)),
        pace = ticks > 1.6 ? 1.5 : ticks > 1.15 ? 1.08 : ticks < 0.25 ? 0.75 : 1;
      this.shownClockMs = now - behind + Math.min(behind, dt * 1000 * Math.max(1, speed) * pace);
    }
    return this.shownClockMs;
  }
  // Keeps the technician in sight behind a wall while the camera follows them: how much steeper it
  // looks, and the pieces that are faded because it would have to look too steeply over them.
  seePast(player, ease) {
    let pitch = this.pitch,
      through = new Set();
    if (this.follow && !this.atLandmark && !this.indoorArea && this.model.community) {
      const [x, , z] = toWorld(player),
        side = this.mirrored ? -1 : 1;
      ({ pitch, through } = this.ground.lookOver(
        [x, (this.body.footing || 0) + 0.9, z],
        [Math.sin(this.yaw) * side, Math.cos(this.yaw)],
        this.pitch,
        this.currentDistance,
      ));
    }
    this.lift = ease(this.lift || 0, pitch - this.pitch);
    this.faded ??= new Map();
    for (const mesh of through)
      if (!this.faded.has(mesh)) this.faded.set(mesh, { full: mesh.opacity, left: 1 });
    for (const [mesh, fade] of this.faded) {
      fade.left = ease(fade.left, through.has(mesh) ? 0.12 : 1);
      if (fade.left < 1) mesh.opacity = (fade.full ?? 1) * fade.left;
      else {
        if (fade.full === undefined) delete mesh.opacity;
        else mesh.opacity = fade.full;
        this.faded.delete(mesh);
      }
    }
  }
  render(t, dt, s = this.getState()) {
    this.animate(s, t, dt);
    this.react(s);
    const width = Math.max(1, this.canvas.clientWidth),
      height = Math.max(1, this.canvas.clientHeight),
      dpr = Math.min(this.renderer.maxPixelRatio || 2, globalThis.devicePixelRatio || 1);
    if (
      this.canvas.width !== Math.round(width * dpr) ||
      this.canvas.height !== Math.round(height * dpr)
    ) {
      this.canvas.width = Math.round(width * dpr);
      this.canvas.height = Math.round(height * dpr);
    }
    this.width = width;
    this.height = height;
    if (this.follow) {
      const p = toWorld(s.player),
        floor = this.atLandmark
          ? this.model.floorHeight(p[0], p[2])
          : Math.max(0, (this.body.footing || 0) - 0.3);
      this.target = [p[0], 0.65 + floor, p[2]];
    } else if (this.atLandmark) this.target[1] = this.landmarkGaze();
    const smooth = s.reduced ? 1 : 1 - Math.exp(-dt * 7);
    // Exponential easing never quite arrives: snap once within a millimetre, so the camera (and
    // every label projected through it) comes to rest instead of creeping every frame.
    const ease = (from, to) => (Math.abs(to - from) < 1e-3 ? to : from + (to - from) * smooth);
    for (let i = 0; i < 3; i++) this.currentTarget[i] = ease(this.currentTarget[i], this.target[i]);
    const fittedDistance = Math.min(
      this.communityView ? 380 : this.landscapeView ? 180 : 95,
      this.distance * (this.overview ? Math.max(1, 1.6 / (width / height)) : 1),
    );
    this.currentDistance = ease(this.currentDistance, fittedDistance);
    // Mirrored homes are drawn through a left-right flip after the view transform: the camera
    // orbits the flipped scene as usual while the model, animations and game logic stay as built.
    this.seePast(s.player, ease);
    const r = this.currentDistance,
      pitch = this.pitch + (this.skyView ? 0 : this.lift),
      { mirrored } = this,
      flip = (p) => (mirrored ? [-p[0], p[1], p[2]] : p),
      ground = toWorld(s.player),
      target = this.skyView
        ? [
            flip(ground)[0] - Math.sin(this.yaw) * Math.cos(this.pitch) * 20,
            (this.model.floorHeight?.(ground[0], ground[2]) || 0) + 1.7 - Math.sin(this.pitch) * 20,
            ground[2] - Math.cos(this.yaw) * Math.cos(this.pitch) * 20,
          ]
        : flip(this.currentTarget),
      viewEye = this.skyView
        ? [flip(ground)[0], (this.model.floorHeight?.(ground[0], ground[2]) || 0) + 1.7, ground[2]]
        : [
            target[0] + Math.sin(this.yaw) * Math.cos(pitch) * r,
            target[1] + Math.sin(pitch) * r,
            target[2] + Math.cos(this.yaw) * Math.cos(pitch) * r,
          ],
      // The camera position in model space, for fog and transparency sorting.
      eye = flip(viewEye);
    this.eye = eye;
    this.focus = flip(target);
    updateSky(this.model.sky, this.day, t, s.reduced, this.yaw, s.env, 0, {
      ...this.skyContext,
      eye,
      mirrored,
    });
    const view = lookAt(viewEye, target);
    const fov = this.skyView ? 0.78 / (this.skyZoom || 1) : 0.78;
    this.pixelScale = height / 2 / Math.tan(fov / 2);
    // Keep depth precision at town scale; a fixed ten-centimetre near plane makes
    // river banks and terrain edges flicker when viewed from hundreds of metres away.
    const near = this.skyView ? 0.1 : Math.max(0.1, this.currentDistance * 0.01),
      far =
        this.renderer.viewDistance ??
        (this.communityView ? 650 : this.landscapeView || this.currentDistance > 95 ? 320 : 160);
    this.matrix = multiply(
      perspective(fov, width / height, near, far),
      mirrored ? multiply(view, MIRROR) : view,
    );
    // Lightning briefly lights the whole scene, most visibly at night.
    const flash = this.flash || 0,
      day = Math.max(
        this.skyView
          ? clamp(((this.model.sky?.ephemeris.sun.altitude ?? 12) + 12) / 24, 0.04, 1)
          : clamp(s.env.light / 65, 0.04, 1),
        flash * 0.85,
      ),
      // Sky colour: deep navy at night to a soft sky blue by day (also used as distance fog);
      // a flash washes it towards pale violet-white.
      fog = [0.09 + day * 0.6, 0.13 + day * 0.68, 0.22 + day * 0.7].map(
        (c, i) => c + ([0.85, 0.86, 0.95][i] - c) * flash * 0.7,
      );
    const sunlight = worldSunlight(s, this.model.sky?.ephemeris);
    if (mirrored) sunlight.direction[0] *= -1;
    if (!s.paused && !s.reduced)
      this.surfaceTime = s.simClockMs !== undefined ? s.simClockMs / 1000 : this.visualClock;
    // The twelve shadow casters nearest the camera target; squared distance measured once each.
    const [tx, , tz] = this.currentTarget;
    const shadows = this.model.visualShadows
      .map((caster) => ({ caster, d: (caster.x - tx) ** 2 + (caster.z - tz) ** 2 }))
      .sort((a, b) => a.d - b.d)
      .slice(0, 12)
      .map(({ caster }) => caster);
    const candidates = [];
    // Street lamps sit high and light a wider circle than lamps at head height.
    for (const lamp of [...this.model.lamps, ...this.model.community.lights])
      if (lamp.emission)
        candidates.push({
          pos: lamp.pos,
          color: [1, 0.79, 0.47],
          range: lamp.streetLamp ? 10 : 5.5,
        });
    for (const lamp of this.streetLights || [])
      if (lamp.emission) candidates.push({ pos: lamp.pos, color: [1, 0.82, 0.55], range: 8 });
    for (const home of this.model.community.residences)
      if (home.lamp.emission) candidates.push({ pos: home.lamp.pos, color: [1, 0.77, 0.43] });
    for (const civic of [...this.model.community.civic, ...(this.model.community.recreation || [])])
      if (civic.lamp?.emission) candidates.push({ pos: civic.lamp.pos, color: [1, 0.77, 0.43] });
    for (const section of this.model.community.sections || [])
      if (section.lamp.emission) candidates.push({ pos: section.lamp.pos, color: [1, 0.77, 0.43] });
    for (const lamp of this.model.landmark?.lamps || [])
      if (lamp.emission) candidates.push({ pos: lamp.pos, color: [1, 0.82, 0.55], range: 9 });
    for (const lamp of siteLamps(this.model))
      candidates.push({ pos: lamp.pos, color: color(lamp.color).slice(0, 3), range: 7 });
    // The student's own lamps come before the town's: they are what the program is there to light.
    for (const [d, own] of [
      ...this.deviceObjects.map((d) => [d, true]),
      ...[...this.placed.values()].flatMap((set) => set.records.map((d) => [d, false])),
    ])
      if (d.light?.emission)
        candidates.push({
          pos: d.light.pos,
          color: color(d.light.color)
            .slice(0, 3)
            .map((v) => v * Math.sqrt(d.light.emission * d.power * (1 - day * 0.72))),
          range: d.range,
          own,
        });
    const away = (lamp) =>
      Math.hypot(lamp.pos[0] - this.target[0], lamp.pos[2] - this.target[2]) - (lamp.own ? 25 : 0);
    candidates.sort((a, b) => away(a) - away(b));
    this.renderer.render({
      pixelWidth: this.canvas.width,
      pixelHeight: this.canvas.height,
      // The same view as matrix, for renderers that build their own camera; positions are in
      // drawn space (after the mirror flip), which is model space with x negated when mirrored.
      camera: { eye: viewEye, target, fov, near, far, aspect: width / height, mirrored },
      matrix: this.matrix,
      pixelScale: this.pixelScale,
      eye,
      fog,
      day,
      sun: sunlight,
      time: this.surfaceTime || 0,
      shadows,
      wet: s.env.wetness || 0,
      haze: this.haze || 0,
      // The observer camera sits high above the community; haze should describe the
      // district's visibility rather than wash out everything because of that height.
      fogOffset: this.communityView ? Math.max(0, this.currentDistance - 35) : 0,
      lights: candidates
        .slice(0, this.renderer.maxLamps || 8)
        .map((lamp) => ({ ...lamp, range: lamp.range ?? 5.5 })),
      // For the detailed renderer's sky and night light (world-renderer-detailed.js).
      moon: this.moonlight(mirrored),
      cloud: (s.env.cloud || 0) / 100,
      wind: s.env.wind || 0,
      breezes: s.reduced ? [] : this.breezes,
      rain: clamp(s.env.rain || 0, 0, 100),
      snow: weatherEffects(s.env).snow,
      still: s.reduced,
      clock: this.visualClock,
      // The date and the place it is seen from, for the clocks on the walls.
      when: this.skyContext,
      // For bodies with weight (three-body.js): the seconds since the last frame, and the floor.
      step: this.step,
      ground: (x, z, key) =>
        key === 'player'
          ? this.ground.height(x, z, this.body.footing ?? undefined)
          : this.floorAt(x, z),
      storm: Math.max((s.env.rain || 0) / 60, ((s.env.cloud || 0) - 80) / 40),
      // For the realm it builds around the town (realm/).
      world: this.model,
      city: this.model.cityId,
      roofs: this.roofsShown,
      openRoofs: this.openRoofs,
      // What the technician's program is doing with the landmark, and how high its forecourt is
      // when that is what the camera looks at.
      landmark: this.model.landmark?.now,
      floor: this.atLandmark ? COURT.y : this.follow ? this.currentTarget[1] - 0.65 : 0,
      // Looking at the sky is through the technician's own eyes, so their body is left out.
      objects: this.skyView
        ? this.model.objects.filter((o) => o.actor !== 'player')
        : this.withoutThoseInTheWay(),
      // Rigged people for renderers that draw them (see three-characters.js); the others draw
      // each one's stand-in figure, which is already among the objects.
      characters: (this.model.characters || []).filter(
        (c) => (!this.skyView || c.key !== 'player') && !this.inTheWay(c),
      ),
    });
    this.onFrame?.(this, s);
  }
  moonlight(mirrored) {
    const moon = this.model.sky?.ephemeris?.moon;
    if (!moon) return null;
    const [x, y, z] = moon.direction;
    return { direction: [mirrored ? -x : x, y, z], illumination: moon.illumination };
  }
  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    for (const [type, handler, options] of this.controlListeners)
      this.canvas.removeEventListener?.(type, handler, options);
    this.controlListeners = [];
    this.drag = null;
    this.canvas.style.cursor = 'grab';
    this.renderer.dispose();
  }
}
