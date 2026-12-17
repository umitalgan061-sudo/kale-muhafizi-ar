import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';

import { roster, roles } from './roster.js';
export const windup = (kind) => (kind === 'boss' ? 0.57 : kind === 'runner' ? 0.22 : 0.36);
export const period = (kind) => (kind === 'boss' ? 2 : 1.4);

function release(scene) {
  scene.traverse((o) => {
    if (!o.isMesh) return;
    o.skeleton?.dispose();
    o.geometry.dispose();
    for (const t of new Set(Object.values(o.material).filter((v) => v?.isTexture))) {
      t.dispose();
      t.image?.close?.();
    }
    o.material.dispose();
  });
}

// One copy of the mesh, material and textures per archetype. Each soldier
// gets its own bone hierarchy, so strikes and strides never reset a neighbour.
export class Warriors {
  constructor(isWaiting = () => false) {
    this.isWaiting = isWaiting;
    this.models = new Map();
    this.pending = new Map();
    this.active = new Map();
    this.upcoming = [];
    this.marks = new Map();
    this.loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  }
  // Keep the four default models as immediate stand-ins on slow connections.
  // Evict old previews, never an actor being rendered or about to spawn.
  trim(keep) {
    for (const [id, scene] of this.models) {
      if (this.models.size <= 10) break;
      if (
        id === keep ||
        roles[id] ||
        this.active.has(id) ||
        this.upcoming.includes(id) ||
        this.isWaiting(id)
      )
        continue;
      this.models.delete(id);
      release(scene);
    }
  }
  request(id) {
    if (this.disposed || !Object.hasOwn(roster, id)) return Promise.resolve(false);
    if (this.models.has(id)) {
      const cached = this.models.get(id);
      this.models.delete(id);
      this.models.set(id, cached);
      return Promise.resolve(true);
    }
    if (!this.pending.has(id)) {
      this.pending.set(
        id,
        this.load(id).finally(() => this.pending.delete(id)),
      );
    }
    return this.pending.get(id);
  }
  anticipate(ids) {
    this.upcoming = ids;
    ids.forEach((id) => this.request(id));
    this.trim();
  }
  async load(kind) {
    try {
      const { scene } = await this.loader.loadAsync('./units/' + kind + '.glb');
      if (this.disposed) {
        release(scene);
        return;
      }
      const body = scene.getObjectByProperty('isSkinnedMesh', true);
      if (!body?.skeleton?.getBoneByName('Helm')) {
        release(scene);
        throw Error('İskelet bulunamadı');
      }
      if (!roles[kind]) body.material.side = THREE.DoubleSide;
      body.material.metalness = 0.68;
      body.material.roughness = 0.86;
      body.material.normalScale.setScalar(0.82);
      // The long cloak and the shield face the camera on alternate sides of the board.
      body.material.color.setScalar(kind === 'tank' ? 1.05 : 1.28);
      this.models.set(kind, scene);
      this.trim(kind);
      return true;
    } catch (error) {
      console.warn('Savaşçı yüklenemedi', kind, error.message);
      return false;
    }
  }
  prepare() {
    for (const k of Object.keys(roles)) if (!this.marks.has(k)) this.marks.set(k, footmark(k));
    return (this.ready ??= Promise.all(Object.keys(roles).map((k) => this.request(k))));
  }
  marker(kind) {
    const mark = this.marks.get(kind).clone();
    mark.material = mark.material.clone();
    return mark;
  }
  create(kind) {
    const source = this.models.get(kind);
    if (!source) return null;
    this.active.set(kind, (this.active.get(kind) ?? 0) + 1);
    return new Warrior(clone(source), kind, () => {
      const count = this.active.get(kind) - 1;
      if (count) this.active.set(kind, count);
      else this.active.delete(kind);
      this.trim();
    });
  }
  dispose() {
    this.disposed = true;
    this.models.forEach(release);
    this.models.clear();
    this.marks.forEach((m) => {
      m.geometry.dispose();
      m.material.map.dispose();
      m.material.dispose();
    });
    this.marks.clear();
  }
}

const smooth = (a, b, x) => THREE.MathUtils.smoothstep(x, a, b);
class Warrior {
  constructor(root, kind, releaseActor) {
    this.releaseActor = releaseActor;
    this.root = root;
    this.kind = kind;
    this.mesh = root.getObjectByProperty('isSkinnedMesh', true);
    this.bones = Object.fromEntries(this.mesh.skeleton.bones.map((b) => [b.name, b]));
    this.hipY = this.bones.Hip.position.y;
    // Conservative, stable bounds for a raised sword. Avoid CPU skinning for culling.
    this.mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.52, 0), 0.95);
  }
  pose(state, phase, cooldown = 0, climb = 1) {
    const b = this.bones,
      kind = this.kind;
    if (roster[kind].style !== 'original') return this.animateUnit(state, phase, cooldown, climb);
    const runs = kind === 'runner',
      spear = kind === 'grunt',
      heavy = kind === 'boss',
      tank = kind === 'tank';
    const fighting = state === 'attacking',
      lifted = state === 'held' || state === 'thrown',
      rising = state === 'climbing';
    const step = Math.sin(phase),
      swing = Math.cos(phase);
    const stride = fighting || lifted ? 0 : runs ? 0.47 : tank ? 0.23 : heavy ? 0.3 : 0.33;
    const pre = windup(kind);
    // The hit frame is the same game-clock instant as physical castle damage.
    const time = cooldown <= pre ? -cooldown : period(kind) - cooldown;
    const ready =
      fighting && time < 0 ? smooth(-pre, -pre * 0.42, time) * (1 - smooth(-pre * 0.42, 0, time)) : 0;
    const hit = fighting ? smooth(-pre * 0.44, 0, time) * (1 - smooth(0.025, 0.42, time)) : 0;
    const bend = lifted ? 0.23 : rising ? (1 - climb) * 0.5 : 0;
    b.Hip.position.y = 0.5 - 0.034 * Math.abs(step) * stride - 0.045 * hit - 0.035 * bend;
    b.Hip.position.z = 0.044 * hit - 0.018 * ready;
    b.Hip.rotation.y = step * stride * 0.23;
    b.Spine.rotation.set(
      (runs ? 0.18 : 0.055) + hit * 0.22 - ready * 0.13 + bend,
      -step * stride * 0.55 + hit * 0.42 - ready * 0.28,
      0.045 * swing * stride,
    );
    b.Helm.rotation.set(-0.04 - hit * 0.12 - bend * 0.35, -b.Spine.rotation.y * 0.62, 0);
    b.Mantle.rotation.x = 0.09 + stride * (0.43 + 0.18 * Math.sin(phase * 2 - 0.6)) + 0.13 * hit;
    for (let i = 0; i < 2; i++) {
      const d = i === 0 ? 1 : -1;
      const lift = Math.max(0, swing * d);
      const knee = stride * (0.23 + lift * 1.12) + (lifted ? 0.55 : 0.06) + hit * (i ? 0.18 : 0.28);
      const thigh = -step * d * stride - knee * 0.49 - 0.023 + hit * (i ? 0.18 : -0.19);
      b['Thigh' + i].rotation.x = thigh;
      b['Knee' + i].rotation.x = knee;
      b['Boot' + i].rotation.x = -(thigh + knee) * 0.84 + lift * stride * 0.16;
      const arm = b['Arm' + i],
        elbow = b['Elbow' + i];
      arm.rotation.set(step * d * stride * (spear ? 0.16 : 0.56) - bend * 0.85, 0, -d * bend * 0.38);
      elbow.rotation.x = -0.065;
      if (i === 0) {
        if (spear) {
          arm.rotation.x += -0.22 * hit + 0.17 * ready;
          elbow.rotation.x += 0.88 * hit + 0.16;
        } else {
          arm.rotation.x += -0.85 * ready - 0.52 * hit - 0.18;
          arm.rotation.z -= 0.26 * ready;
          arm.rotation.y += 0.34 * hit;
          elbow.rotation.x -= 0.63 * ready + 0.25 * hit;
        }
      } else {
        arm.rotation.x -= 0.18 * ready + 0.12 * hit;
        if (runs) arm.rotation.y = -0.26 * hit;
      }
    }
  }
  animateUnit(state, phase, cooldown, climb) {
    const { style, role } = roster[this.kind];
    const b = this.bones,
      run = role === 'runner',
      giant = role === 'boss',
      attack = state === 'attacking';
    const held = state === 'held' || state === 'thrown',
      climbLean = state === 'climbing' ? 1 - climb : 0;
    const gait = held || attack ? 0 : style === 'spell' ? 0 : run ? 0.38 : giant ? 0.235 : 0.286;
    const step = Math.sin(phase),
      lift = Math.cos(phase);
    const pre = windup(role),
      t = cooldown <= pre ? -cooldown : period(role) - cooldown;
    const pull = attack && t < 0 ? smooth(-pre, -pre * 0.4, t) * (1 - smooth(-pre * 0.4, 0, t)) : 0;
    const hit = attack ? smooth(-pre * 0.38, 0, t) * (1 - smooth(0.02, 0.39, t)) : 0;
    const lean = held ? 0.2 : 0.28 * climbLean;
    const magic = ['magic', 'sage', 'spell'].includes(style);
    const locked = ['great', 'bow', 'wing', 'spell'].includes(style) || this.kind === 'dwarf';
    const thrust = style === 'pole' || style === 'blade';
    const swing = style === 'hammer' || style === 'claw';
    const weight = style === 'great' ? 0.32 : style === 'bow' ? 0.11 : magic ? 0.14 : 0.21;
    this.root.position.y = style === 'spell' ? 0.026 + 0.018 * Math.sin(phase) : 0;
    b.Hip.position.z = 0.044 * hit - 0.022 * pull;
    b.Hip.position.y = this.hipY - 0.023 * hit - 0.032 * lean - 0.025 * gait * Math.abs(step);
    b.Hip.rotation.y = 0.15 * step * gait;
    b.Spine.rotation.set(
      (run ? 0.105 : 0.032) + lean + hit * weight - pull * 0.115,
      0.3 * hit - 0.2 * pull - 0.28 * gait * step,
      0.045 * step * gait,
    );
    b.Helm.rotation.set(-lean * 0.5 - hit * 0.08, -b.Spine.rotation.y * 0.42, 0);
    b.Mantle.rotation.x = 0.08 + 0.15 * gait + 0.08 * hit;
    for (let side = 0; side < 2; side++) {
      const sign = side === 0 ? 1 : -1;
      const knee = 0.034 + gait * (0.21 + Math.max(0, lift * sign) * 1.12) + (held ? 0.35 : 0.13 * hit);
      const thigh = -knee * 0.51 - step * gait * sign + 0.135 * hit * sign;
      b['Thigh' + side].rotation.x = thigh;
      b['Knee' + side].rotation.x = knee;
      b['Boot' + side].rotation.x = -0.83 * (knee + thigh);
      if (locked) continue;
      const hand = side === (style === 'sage' ? 1 : 0);
      const reach = ['hunter', 'fjord', 'desert', 'zulu', 'ogre'].includes(this.kind)
        ? 0.22
        : magic
          ? 0.21
          : swing
            ? 0.55
            : thrust
              ? 0.39
              : 0.46;
      const drive = hand || style === 'paired' ? hit * reach : hit * 0.1;
      const cock = hand ? (thrust ? 0.12 : -0.32) * pull : -0.06 * pull;
      const arm = b['Arm' + side];
      arm.rotation.set(
        (style === 'pole' || magic ? 0.14 : 0.33) * gait * step * sign - drive + cock - lean * 0.48,
        (hand ? 0.22 : -0.08) * hit,
        -sign * pull * 0.095,
      );
      b['Elbow' + side].rotation.x = hand
        ? style === 'pole' || magic
          ? drive * 1.83
          : -(0.18 * pull + 0.09 * hit)
        : 0;
    }
  }
  dispose() {
    this.mesh.skeleton.dispose();
    this.releaseActor?.();
    this.releaseActor = null;
  }
}

// The centre is a soft contact shadow. A narrow rim keeps units readable
// on dark wood and doubles as the attack telegraph.
function footmark(kind) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const c = canvas.getContext('2d'),
    gradient = c.createRadialGradient(64, 64, 2, 64, 64, 57);
  gradient.addColorStop(0, '#090816c9');
  gradient.addColorStop(0.58, '#0b0a1c66');
  gradient.addColorStop(1, '#07061500');
  c.fillStyle = gradient;
  c.fillRect(0, 0, 128, 128);
  c.strokeStyle = kind === 'boss' ? '#ffc04d' : '#ff7455';
  c.lineWidth = 3;
  c.beginPath();
  c.arc(64, 64, 54, 0, Math.PI * 2);
  c.stroke();
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const pad = new THREE.Mesh(
    new THREE.PlaneGeometry(0.155, 0.155),
    new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false }),
  );
  pad.rotation.x = -Math.PI / 2;
  pad.position.y = 0.003;
  return pad;
}
