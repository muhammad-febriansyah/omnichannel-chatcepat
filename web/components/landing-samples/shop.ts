/* Small 3D shop for sample 3. Drawn only when its state changes, there is no render loop. */
import * as THREE from "three";

export type ShopState = {
  /** 0 = night, 1 = opening time. */
  day: number;
  /** 0 = sign says closed, 1 = open. */
  open: number;
  /** Per chat: 0 = not there yet, 1 = shown above the roof. */
  chats: number[];
  /** Per chat: 1 once it has a reply. */
  replied: number[];
};

const CHAT_COLORS = ["#4fae7c", "#b8648f", "#5b9bc9", "#4fae7c"];
const mix = (a: string, b: string, t: number) => new THREE.Color(a).lerp(new THREE.Color(b), t);

function label(text: string, bg: string, fg: string, w = 512, h = 128, size = 72) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const x = c.getContext("2d")!;
  x.fillStyle = bg;
  x.fillRect(0, 0, w, h);
  x.fillStyle = fg;
  x.font = `600 ${size}px Poppins, sans-serif`;
  x.textAlign = "center";
  x.textBaseline = "middle";
  x.fillText(text, w / 2, h / 2 + 4);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** Speech bubble outline, 1 unit wide. */
function bubbleShape() {
  const s = new THREE.Shape();
  const [w, h, r] = [0.5, 0.36, 0.16];
  s.moveTo(-w + r, -h).lineTo(-0.22, -h).lineTo(-0.3, -h - 0.17).lineTo(-0.02, -h).lineTo(w - r, -h);
  s.quadraticCurveTo(w, -h, w, -h + r).lineTo(w, h - r).quadraticCurveTo(w, h, w - r, h).lineTo(-w + r, h);
  s.quadraticCurveTo(-w, h, -w, h - r).lineTo(-w, -h + r).quadraticCurveTo(-w, -h, -w + r, -h);
  return s;
}

function stroke(points: [number, number][]) {
  const curve = new THREE.CurvePath<THREE.Vector3>();
  for (let i = 1; i < points.length; i++) curve.add(new THREE.LineCurve3(new THREE.Vector3(...points[i - 1], 0), new THREE.Vector3(...points[i], 0)));
  return new THREE.TubeGeometry(curve as unknown as THREE.Curve<THREE.Vector3>, 24, 0.035, 8);
}

export function createShop(canvas: HTMLCanvasElement) {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
  renderer.shadowMap.enabled = true;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(26, 1, 0.1, 60);

  const mat = (color: string, extra: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, ...extra });
  const add = (geo: THREE.BufferGeometry, material: THREE.Material | THREE.Material[], x: number, y: number, z: number, parent: THREE.Object3D = scene) => {
    const m = new THREE.Mesh(geo, material);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  };
  const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);

  // Ground and pavement
  add(new THREE.CylinderGeometry(3.9, 3.9, 0.3, 72), mat("#a9b6d2"), 0, -0.15, 0);
  add(box(4.6, 0.08, 1.1), mat("#c3cde2"), 0, 0.04, 1.75);

  // Building
  const wall = mat("#d5dcec");
  add(box(3.6, 2.3, 2.2), wall, 0, 1.15, -0.1);
  add(box(3.64, 0.32, 2.24), mat("#7f8fbb"), 0, 0.16, -0.1);
  add(box(3.9, 0.16, 2.5), mat("#53639b"), 0, 2.38, -0.1);
  add(box(3.9, 0.16, 0.1), mat("#6a7ab0"), 0, 2.54, 1.1);
  const boardFace = label("Senja Tas", "#33458f", "#eef1f8");
  const board = mat("#ffffff", { map: boardFace, emissive: "#ffffff", emissiveMap: boardFace, emissiveIntensity: 0.35 });
  const boardSide = mat("#33458f");
  add(box(2.1, 0.52, 0.12), [boardSide, boardSide, boardSide, boardSide, board, boardSide], 0, 2.78, 1.12);

  // Awning: striped, leaning forward over the window and the door
  const awning = new THREE.Group();
  awning.position.set(0, 2.02, 1);
  awning.rotation.x = 0.5;
  scene.add(awning);
  const stripes = [mat("#4a62bd"), mat("#e2e7f2")];
  for (let i = 0; i < 9; i++) add(box(0.4, 0.06, 0.86), stripes[i % 2], -1.6 + i * 0.4, 0, 0.42, awning);

  // Window with the bag on display
  const glass = mat("#ffffff", { roughness: 0.4 });
  add(box(1.9, 1.2, 0.06), mat("#53639b"), -0.62, 1.02, 1.01);
  add(box(1.74, 1.04, 0.06), glass, -0.62, 1.02, 1.03);
  const leather = mat("#8a5f3e");
  add(box(1.74, 0.07, 0.3), mat("#6a7ab0"), -0.62, 0.52, 1.16);
  add(box(0.5, 0.4, 0.18), leather, -0.62, 0.76, 1.18);
  add(new THREE.TorusGeometry(0.15, 0.025, 10, 28, Math.PI), leather, -0.62, 0.95, 1.18);
  add(box(0.32, 0.28, 0.14), mat("#5c6fae"), -1.16, 0.7, 1.18);
  add(new THREE.TorusGeometry(0.1, 0.02, 10, 24, Math.PI), mat("#5c6fae"), -1.16, 0.84, 1.18);
  add(box(0.3, 0.36, 0.14), mat("#b58a5f"), -0.1, 0.74, 1.18);
  add(new THREE.TorusGeometry(0.09, 0.02, 10, 24, Math.PI), mat("#b58a5f"), -0.1, 0.92, 1.18);

  // Door and its turning sign
  add(box(0.86, 1.66, 0.06), mat("#53639b"), 1.12, 0.85, 1.01);
  const doorGlass = mat("#ffffff", { roughness: 0.4 });
  add(box(0.66, 1.4, 0.06), doorGlass, 1.12, 0.87, 1.03);
  const side = mat("#e2e7f2");
  const sign = add(box(0.56, 0.24, 0.03), [side, side, side, side, mat("#ffffff", { map: label("TUTUP", "#e9ecf4", "#7a3f3f", 256, 110, 62) }), mat("#ffffff", { map: label("BUKA", "#e9ecf4", "#2f6b4c", 256, 110, 62) })], 1.12, 1.12, 1.12);

  // Trees and street lamp
  const leaf = mat("#6f9a94", { flatShading: true });
  const trunk = mat("#7a6a63");
  for (const [x, z, s] of [[-2.55, 0.5, 1], [2.6, -0.9, 1.25], [-2.3, -1.4, 0.8]]) {
    add(new THREE.CylinderGeometry(0.06 * s, 0.08 * s, 0.8 * s, 10), trunk, x, 0.4 * s, z);
    add(new THREE.IcosahedronGeometry(0.55 * s, 1), leaf, x, 1.15 * s, z);
    add(new THREE.IcosahedronGeometry(0.38 * s, 1), leaf, x + 0.1 * s, 1.62 * s, z);
  }
  const pole = mat("#53639b");
  add(new THREE.CylinderGeometry(0.035, 0.05, 2.1, 12), pole, 2.3, 1.05, 1.55);
  const bulb = mat("#ffffff");
  add(new THREE.SphereGeometry(0.15, 24, 16), bulb, 2.3, 2.2, 1.55);

  // Chats above the roof: three dots while waiting, a tick or a clock once handled
  const shape = new THREE.ExtrudeGeometry(bubbleShape(), { depth: 0.12, bevelEnabled: true, bevelSize: 0.025, bevelThickness: 0.025, bevelSegments: 3, curveSegments: 10 });
  const ink = new THREE.MeshBasicMaterial({ color: "#f3f5fa" });
  const amber = new THREE.MeshBasicMaterial({ color: "#f0c987" });
  const chats = CHAT_COLORS.map((color, i) => {
    const g = new THREE.Group();
    g.position.set(-1.95 + i * 1.3, 3.72 + (i % 2) * 0.22, 0.7);
    scene.add(g);
    add(shape, mat(color, { emissive: color, emissiveIntensity: 0.25 }), 0, 0, 0, g).castShadow = false;
    const dots = new THREE.Group();
    for (const x of [-0.2, 0, 0.2]) add(new THREE.SphereGeometry(0.055, 14, 10), ink, x, 0, 0.17, dots).castShadow = false;
    const team = i === CHAT_COLORS.length - 1;
    const mark = new THREE.Group();
    add(team ? new THREE.TorusGeometry(0.18, 0.032, 10, 32) : stroke([[-0.17, 0], [-0.04, -0.13], [0.19, 0.13]]), team ? amber : ink, 0, 0, 0.17, mark).castShadow = false;
    if (team) add(stroke([[0, 0.11], [0, 0], [0.08, -0.04]]), amber, 0, 0, 0.17, mark).castShadow = false;
    g.add(dots, mark);
    return { g, dots, mark };
  });

  // Light
  const sky = new THREE.HemisphereLight("#ffffff", "#8090b8", 1);
  const key = new THREE.DirectionalLight("#ffffff", 1);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.radius = 5;
  key.shadow.normalBias = 0.03;
  Object.assign(key.shadow.camera, { left: -5, right: 5, top: 6, bottom: -4, near: 1, far: 24 });
  const lamp = new THREE.PointLight("#ffd3a0", 0, 5, 1.6);
  lamp.position.set(2.2, 2.1, 1.8);
  const shopLight = new THREE.PointLight("#ffd3a0", 0, 4, 1.6);
  shopLight.position.set(-0.5, 1.1, 2);
  scene.add(sky, key, lamp, shopLight);

  function resize() {
    const { clientWidth: w, clientHeight: h } = canvas;
    if (!w || !h) return;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // Keep the 8.2-unit-wide scene in frame on any shape of box.
    const distance = Math.max(8.4 / camera.aspect, 6.6) / (2 * Math.tan((camera.fov * Math.PI) / 360));
    camera.position.set(0.5, 0.36, 0.86).normalize().multiplyScalar(distance).add(new THREE.Vector3(0, 1.75, 0));
    camera.lookAt(0, 1.75, 0);
    camera.updateProjectionMatrix();
  }

  function draw(s: ShopState) {
    const d = s.day;
    sky.color = mix("#7f93d6", "#ffffff", d);
    sky.groundColor = mix("#27315f", "#a9b6d2", d);
    sky.intensity = 1.1 + d * 1.1;
    key.color = mix("#93a8f0", "#ffe6c4", d);
    key.intensity = 0.9 + d * 1.3;
    key.position.set(5 - d * 10, 8, 5 + d);
    lamp.intensity = 5 * (1 - d);
    shopLight.intensity = 3.6 * (1 - d) + 1.5 * d;
    glass.color = mix("#d9b98c", "#c4d3ea", d);
    glass.emissive = mix("#a87a45", "#000000", d);
    doorGlass.color = mix("#6d78a6", "#c4d3ea", d);
    bulb.emissive = mix("#ffd9a8", "#3a3a3a", d);
    sign.rotation.y = s.open * Math.PI;
    chats.forEach(({ g, dots, mark }, i) => {
      g.visible = s.chats[i] > 0.01;
      g.scale.setScalar(Math.max(s.chats[i], 0.01) * 0.92);
      g.rotation.y = 0.45 - (1 - s.chats[i]) * 0.8;
      dots.visible = s.replied[i] < 0.5;
      mark.visible = !dots.visible;
    });
    renderer.render(scene, camera);
  }

  function dispose() {
    scene.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      o.geometry.dispose();
      for (const m of [o.material].flat() as THREE.MeshStandardMaterial[]) {
        m.map?.dispose();
        m.dispose();
      }
    });
    renderer.dispose();
  }

  resize();
  return { draw, resize, dispose };
}
