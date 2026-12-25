/* The 3D moon and the four channels that circle it. Positions come from boxes in the page, so CSS stays in charge of layout. */
import * as THREE from "three";
import { SVGLoader } from "three/examples/jsm/loaders/SVGLoader.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { CHANNEL_PATHS } from "@/components/app/channel-icon";

/** Centre and width of a box, in pixels from the top left of the canvas. */
export type Spot = { x: number; y: number; w: number };

export type OrbitState = {
  /** Which moon spot is used; 1.5 is halfway between the second and the third. */
  moon: number;
  /** 0 = channels circle the moon, 1 = they stand on their slots. */
  line: number;
  /** 1 = every channel has disappeared into the moon. */
  gather: number;
  /** Entrance, 0 to 1. */
  appear: number;
};

const { lerp, clamp } = THREE.MathUtils;
const MOON_WIDTH = 3;

function gloss(color: string, extra: THREE.MeshPhysicalMaterialParameters = {}) {
  return new THREE.MeshPhysicalMaterial({ color, roughness: 0.38, clearcoat: 0.7, clearcoatRoughness: 0.25, ...extra });
}

/** Thick shape with soft round edges, centred on z = 0. */
function puffy(shape: THREE.Shape | THREE.Shape[], depth: number, bevel: number) {
  const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelSize: bevel, bevelOffset: -bevel, bevelThickness: bevel, bevelSegments: 10, curveSegments: 40 });
  g.translate(0, 0, -depth / 2);
  return g;
}

const circle = (r: number) => new THREE.Shape().absarc(0, 0, r, 0, Math.PI * 2);

function roundedSquare(s: number, r: number) {
  const p = new THREE.Shape();
  p.moveTo(-s + r, -s).lineTo(s - r, -s).quadraticCurveTo(s, -s, s, -s + r).lineTo(s, s - r).quadraticCurveTo(s, s, s - r, s);
  p.lineTo(-s + r, s).quadraticCurveTo(-s, s, -s, s - r).lineTo(-s, -s + r).quadraticCurveTo(-s, -s, -s + r, -s);
  return p;
}

/** The logo path as shapes one unit in radius, biggest first. */
function logoShapes(d: string, scale = 1) {
  const { paths } = new SVGLoader().parse(`<svg xmlns="http://www.w3.org/2000/svg"><path d="${d}"/></svg>`);
  const move = (p: THREE.Vector2) => new THREE.Vector2(((p.x - 12) / 12) * scale, ((12 - p.y) / 12) * scale);
  const size = (s: THREE.Shape) => new THREE.Box2().setFromPoints(s.getPoints()).getSize(new THREE.Vector2()).x;
  return SVGLoader.createShapes(paths[0])
    .map((s) => {
      const { shape, holes } = s.extractPoints(16);
      const out = new THREE.Shape(shape.map(move));
      out.holes.push(...holes.map((h) => new THREE.Path(h.map(move))));
      return out;
    })
    .sort((a, b) => size(b) - size(a));
}

/** Blends two colours over a geometry along a direction. */
function gradient(g: THREE.BufferGeometry, stops: string[], dir: THREE.Vector2) {
  const colors = stops.map((c) => new THREE.Color(c));
  const pos = g.getAttribute("position");
  const along = Array.from({ length: pos.count }, (_, i) => pos.getX(i) * dir.x + pos.getY(i) * dir.y);
  const min = along.reduce((a, b) => Math.min(a, b), Infinity);
  const max = along.reduce((a, b) => Math.max(a, b), -Infinity);
  const out = new Float32Array(pos.count * 3);
  along.forEach((v, i) => {
    const t = ((v - min) / (max - min)) * (colors.length - 1);
    const k = Math.min(Math.floor(t), colors.length - 2);
    colors[k].clone().lerp(colors[k + 1], t - k).toArray(out, i * 3);
  });
  g.setAttribute("color", new THREE.BufferAttribute(out, 3));
  return g;
}

function mesh(parent: THREE.Object3D, g: THREE.BufferGeometry, m: THREE.Material, z = 0) {
  const o = new THREE.Mesh(g, m);
  o.position.z = z;
  parent.add(o);
  return o;
}

function buildMoon() {
  const root = new THREE.Group();
  // Same drawing as the logo (430 x 420), turned into world units around its centre.
  const v = (x: number, y: number) => new THREE.Vector2((x - 222) / 140, (209 - y) / 140);
  const [cx, cy, r, bx, by, br] = [227, 209, 209, 304, 172, 151];
  const d = Math.hypot(bx - cx, by - cy);
  const to = Math.atan2(by - cy, bx - cx);
  const open = Math.acos((r * r + d * d - br * br) / (2 * r * d));
  const openInner = Math.acos((d * d + br * br - r * r) / (2 * d * br));
  const pts: THREE.Vector2[] = [];
  const trim = 0.13;
  for (let i = 0; i <= 120; i++) {
    const a = lerp(to + open + trim, to - open - trim + Math.PI * 2, i / 120);
    pts.push(v(cx + Math.cos(a) * r, cy + Math.sin(a) * r));
  }
  const tip = (sign: 1 | -1) => v(cx + Math.cos(to + sign * (open + 0.03)) * r, cy + Math.sin(to + sign * (open + 0.03)) * r);
  pts.push(tip(-1));
  // Back along the inside, with the speech bubble's tail cut into it.
  const back = to + Math.PI;
  const TAIL = [[208, 291], [212, 318], [204, 350], [207, 356], [236, 350], [262, 326]];
  let tail = false;
  for (let i = 0; i <= 120; i++) {
    const a = lerp(back + openInner - trim * 1.6, back - openInner + trim * 1.6, i / 120);
    const deg = ((a * 180) / Math.PI + 720) % 360;
    if (deg > 101 && deg < 133) {
      if (!tail) pts.push(...new THREE.SplineCurve(TAIL.map(([x, y]) => v(x, y))).getPoints(24));
      tail = true;
      continue;
    }
    pts.push(v(bx + Math.cos(a) * br, by + Math.sin(a) * br));
  }
  pts.push(tip(1));
  const crescent = gradient(puffy(new THREE.Shape(pts), 0.42, 0.075), ["#2347fa", "#2f7df6", "#45bdf5"], new THREE.Vector2(0.5, 0.86));
  mesh(root, crescent, gloss("#ffffff", { vertexColors: true }));

  const face = new THREE.Group();
  const c = v(bx, by);
  const surface = (len: number) => 0.36 * Math.sqrt(Math.max(1.04 ** 2 - len ** 2, 0));
  face.position.set(c.x, c.y, 0.02);
  root.add(face);
  const disc = mesh(face, new THREE.SphereGeometry(1.04, 64, 48), gloss("#fbf1d6", { roughness: 0.5 }));
  disc.scale.z = 0.36;

  const eyes: THREE.Group[] = [];
  for (const [x, y] of [[283, 166], [361, 126]]) {
    const eye = new THREE.Group();
    const p = v(x, y).sub(c);
    eye.position.set(p.x, p.y, surface(p.length()) - 0.02);
    eye.rotation.z = 0.45;
    const ball = mesh(eye, new THREE.SphereGeometry(0.2, 32, 24), gloss("#1d2a86", { roughness: 0.12 }));
    ball.scale.set(0.82, 1.15, 0.5);
    const shine = new THREE.MeshBasicMaterial({ color: "#ffffff" });
    mesh(eye, new THREE.SphereGeometry(0.052, 16, 12), shine, 0.085).position.set(0.045, 0.09, 0.09);
    mesh(eye, new THREE.SphereGeometry(0.025, 12, 8), shine, 0.09).position.set(-0.03, -0.1, 0.09);
    face.add(eye);
    eyes.push(eye);
  }
  const m = (x: number, y: number) => { const p = v(x, y).sub(c); return new THREE.Vector3(p.x, p.y, surface(p.length()) + 0.005); };
  const smile = new THREE.QuadraticBezierCurve3(m(322, 212), m(378, 240), m(390, 184));
  mesh(face, new THREE.TubeGeometry(smile, 24, 0.042, 12), gloss("#1d2a86", { roughness: 0.2 }));
  for (const [x, y] of [[256, 206], [398, 150]]) {
    const blush = mesh(face, new THREE.SphereGeometry(0.13, 24, 16), gloss("#f7a99c", { roughness: 0.6 }));
    blush.position.copy(m(x, y));
    blush.scale.z = 0.16;
    blush.lookAt(blush.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(blush.position.x, blush.position.y, 1.6)));
  }

  const streak = gloss("#7cc8ff");
  for (const [x1, y1, x2, y2] of [[12, 315, 113, 261], [30, 358, 127, 307], [76, 379, 100, 360]]) {
    const [a, b] = [v(x1, y1), v(x2, y2)];
    const s = mesh(root, new THREE.CapsuleGeometry(0.085, a.distanceTo(b), 8, 20), streak);
    s.position.set((a.x + b.x) / 2, (a.y + b.y) / 2, 0.36);
    s.rotation.z = Math.atan2(b.y - a.y, b.x - a.x) - Math.PI / 2;
  }
  return { root, face, eyes };
}

function buildChannels() {
  const white = () => gloss("#fdfaf2", { roughness: 0.45 });
  const wa = new THREE.Group();
  const [ring, phone] = logoShapes(CHANNEL_PATHS.wa_official);
  mesh(wa, puffy(new THREE.Shape(ring.getPoints(16)), 0.3, 0.17), gloss("#22b965"));
  const inner = logoShapes(CHANNEL_PATHS.wa_official, 0.84);
  mesh(wa, puffy([inner[0], inner[1] ?? phone], 0.06, 0.03), white(), 0.34);

  const ig = new THREE.Group();
  mesh(ig, gradient(puffy(roundedSquare(1, 0.5), 0.3, 0.17), ["#ffc65c", "#ff6a4d", "#e23a86", "#8a45dd", "#4f63e8"], new THREE.Vector2(0.45, 0.9)), gloss("#ffffff", { vertexColors: true }));
  mesh(ig, puffy(logoShapes(CHANNEL_PATHS.instagram, 0.64), 0.08, 0.03), white(), 0.34);

  // Facebook and Telegram logos are discs with the sign cut out, so a white disc behind them shows through.
  const cut = (d: string, color: string) => {
    const g = new THREE.Group();
    mesh(g, puffy(circle(0.97), 0.2, 0.12), white(), -0.1);
    mesh(g, puffy(logoShapes(d), 0.2, 0.05), gloss(color), 0.18);
    return g;
  };
  return [wa, ig, cut(CHANNEL_PATHS.facebook, "#2f74f2"), cut(CHANNEL_PATHS.telegram, "#2fa8e6")];
}

function buildBubble(color: string, ink: string) {
  const g = new THREE.Group();
  const s = new THREE.Shape();
  const [w, h, r] = [1, 0.7, 0.42];
  s.moveTo(-w + r, -h).lineTo(-0.5, -h).lineTo(-0.72, -h - 0.38).lineTo(-0.02, -h).lineTo(w - r, -h).quadraticCurveTo(w, -h, w, -h + r);
  s.lineTo(w, h - r).quadraticCurveTo(w, h, w - r, h).lineTo(-w + r, h).quadraticCurveTo(-w, h, -w, h - r).lineTo(-w, -h + r).quadraticCurveTo(-w, -h, -w + r, -h);
  mesh(g, puffy(s, 0.22, 0.14), gloss(color));
  for (const x of [-0.42, 0, 0.42]) mesh(g, new THREE.SphereGeometry(0.13, 20, 14), gloss(ink), 0.27).position.x = x;
  return g;
}

export function createOrbit(canvas: HTMLCanvasElement) {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: "high-performance" });
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 0.95;
  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = pmrem.fromScene(new RoomEnvironment(), 0.04);
  scene.environment = env.texture;
  scene.environmentIntensity = 0.6;
  const camera = new THREE.PerspectiveCamera(28, 1, 1, 60);
  camera.position.z = 16;
  const viewH = 2 * 16 * Math.tan(THREE.MathUtils.degToRad(14));

  const key = new THREE.DirectionalLight("#fff0d2", 2.1);
  key.position.set(-4, 6, 8);
  const rim = new THREE.DirectionalLight("#8fa4ff", 1);
  rim.position.set(7, -3, -2);
  const warm = new THREE.DirectionalLight("#ff8fb0", 0.8);
  warm.position.set(6, 4, 3);
  scene.add(key, rim, warm);

  const moon = buildMoon();
  const channels = buildChannels();
  const bubbles = [["#ffcf6b", "#5b3a06"], ["#ffffff", "#2347fa"], ["#ff8fb3", "#5e1236"], ["#2347fa", "#ffffff"], ["#ffffff", "#2347fa"], ["#6fdca2", "#0c4a30"]].map(([c, i]) => buildBubble(c, i));
  scene.add(moon.root, ...channels, ...bubbles);

  const path = new THREE.Mesh(new THREE.TorusGeometry(1, 0.004, 8, 200), new THREE.MeshBasicMaterial({ color: "#2347fa", transparent: true, opacity: 0.3 }));
  scene.add(path);

  let w = 1;
  let h = 1;
  let spots: { moon: Spot[]; slots: Spot[] } = { moon: [], slots: [] };
  const world = (s: Spot) => ({ x: ((s.x - w / 2) / h) * viewH, y: ((h / 2 - s.y) / h) * viewH, s: (s.w / h) * viewH });
  const look = new THREE.Vector2();

  function resize() {
    w = canvas.clientWidth || 1;
    h = canvas.clientHeight || 1;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, w < 768 ? 1.5 : 2));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }

  /** `t` in seconds, `pointer` from -1 to 1. */
  function render(s: OrbitState, t: number, pointer: { x: number; y: number }) {
    if (!spots.moon.length) return;
    const k = clamp(Math.floor(s.moon), 0, Math.max(spots.moon.length - 2, 0));
    const a = world(spots.moon[k]);
    const b = world(spots.moon[Math.min(k + 1, spots.moon.length - 1)]);
    const f = s.moon - k;
    const m = { x: lerp(a.x, b.x, f), y: lerp(a.y, b.y, f), s: lerp(a.s, b.s, f) };
    look.lerp(new THREE.Vector2(pointer.x, pointer.y), 0.06);

    const pop = 1 + Math.sin(clamp(s.gather, 0, 1) * Math.PI) * 0.08;
    moon.root.position.set(m.x, m.y + Math.sin(t * 0.9) * m.s * 0.018, 0);
    moon.root.scale.setScalar(Math.max((m.s / MOON_WIDTH) * s.appear * pop, 0.001));
    moon.root.rotation.set(-look.y * 0.22, look.x * 0.38 - 0.12 + (1 - s.appear) * -2.2, Math.sin(t * 0.7) * 0.035);
    moon.face.rotation.set(-look.y * 0.12, look.x * 0.2, 0);
    const blink = Math.abs((t % 4.3) - 0.12) < 0.12 ? 0.1 + Math.abs((t % 4.3) - 0.12) * 7 : 1;
    moon.eyes.forEach((e) => (e.scale.y = Math.min(blink, 1)));

    const free = 1 - s.line;
    path.position.set(m.x, m.y, 0);
    path.rotation.set(-1.28, 0.2, 0);
    path.scale.setScalar(Math.max(m.s * 0.68 * s.appear * free, 0.001));
    path.visible = free > 0.02;

    const orbit = (angle: number, r: number) => {
      const p = new THREE.Vector3(Math.cos(angle) * r, Math.sin(angle) * r, 0).applyEuler(path.rotation);
      return p.add(path.position);
    };
    channels.forEach((g, i) => {
      const from = orbit((i / 4) * Math.PI * 2 + t * 0.22 + 0.5, m.s * 0.68);
      const slot = spots.slots[i] ? world(spots.slots[i]) : m;
      // One after the other, both when lining up and when flying in.
      const line = clamp(s.line * 1.45 - i * 0.15, 0, 1);
      const go = clamp(s.gather * 1.45 - i * 0.15, 0, 1);
      const arc = Math.sin(line * Math.PI) * 0.9;
      const p = new THREE.Vector3(lerp(from.x, slot.x, line), lerp(from.y, slot.y, line) + arc + Math.sin(t * 1.3 + i) * 0.05 * line, lerp(from.z, 0, line) + arc);
      const swirl = Math.sin(go * Math.PI) * 1.3;
      g.position.set(lerp(p.x, m.x, go) + swirl * (i % 2 ? 0.7 : -0.7), lerp(p.y, m.y, go) + swirl * 0.8, lerp(p.z, 0.4, go) + swirl);
      const size = lerp(m.s * 0.115, slot.s / 2, line) * (1 - go * go) * clamp(s.appear * 1.6 - 0.2 - i * 0.1, 0, 1);
      g.scale.setScalar(Math.max(size, 0.001));
      g.visible = size > 0.004;
      g.rotation.set(Math.sin(t * 0.8 + i * 2) * 0.12 - look.y * 0.2, Math.sin(t * 0.6 + i * 1.4) * 0.32 + look.x * 0.35 + (line + go) * Math.PI * 2, Math.sin(t * 0.5 + i) * 0.09);
    });
    bubbles.forEach((g, i) => {
      const r = m.s * (0.7 + (i % 3) * 0.06);
      g.position.copy(orbit((i / 6) * Math.PI * 2 - t * 0.12 + 0.2, r)).add(new THREE.Vector3(0, Math.sin(i * 2.4) * m.s * 0.34 + Math.sin(t + i) * 0.05, 0));
      const size = m.s * (0.05 + (i % 3) * 0.012) * free * clamp(s.appear * 2 - 0.6 - i * 0.07, 0, 1);
      g.scale.setScalar(Math.max(size, 0.001));
      g.visible = size > 0.004;
      g.rotation.set(0.1, Math.sin(t * 0.7 + i) * 0.45, Math.sin(t * 0.6 + i * 2) * 0.16);
    });
    renderer.render(scene, camera);
  }

  function dispose() {
    scene.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      o.geometry.dispose();
      (o.material as THREE.Material).dispose();
    });
    env.dispose();
    pmrem.dispose();
    renderer.dispose();
  }

  return { render, resize, dispose, place: (next: typeof spots) => void (spots = next) };
}
