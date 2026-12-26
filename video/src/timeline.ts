// Turns a recording (scripts/record.mjs) into frame numbers.
import { LOOKS } from "./Backdrop";
import channel from "./recording/channel.json";
import botfather from "./recording/botfather.json";
import telegram from "./recording/telegram.json";
import inbox from "./recording/inbox.json";
import komentar from "./recording/komentar.json";
import produk from "./recording/produk.json";
import pengetahuan from "./recording/pengetahuan.json";
import flow from "./recording/flow.json";
import aktif from "./recording/aktif.json";
import kontak from "./recording/kontak.json";
import broadcast from "./recording/broadcast.json";
import laporan from "./recording/laporan.json";
import paket from "./recording/paket.json";

export const FPS = 30;
export const PAGE = { w: 1440, h: 810 };

type Event = {
  t: string; text?: string; s?: number; file?: string; files?: string[]; kind?: string;
  rect?: number[] | null; x?: number; y?: number; to?: number[];
};
export type Sound = "click" | "key0" | "key1" | "key2" | "pop" | "whoosh" | "ding" | "drop" | "step" | "scroll";
export type Camera = { at: number; x: number; y: number; scale: number };
export type Point = { at: number; x: number; y: number };
export type Scene = {
  id: string; title: string; look: keyof typeof LOOKS; length: number;
  images: { at: number; file: string }[]; camera: Camera[]; cursor: Point[]; presses: number[];
  steps: { at: number; text: string }[]; sites: { at: number; text: string }[]; sounds: { at: number; name: Sound }[];
  drags: { from: number; to: number; rect: number[]; file: string }[];
};

const CAMERA_MOVE = 24;
const MIN_STEP = 72; // a caption needs time to be read
export const LEAD = 26; // the window is still arriving during these first frames

const frameOf = (rect: number[] | null | undefined): Omit<Camera, "at"> => {
  if (!rect) return { x: PAGE.w / 2, y: PAGE.h / 2, scale: 1 };
  const [x, y, w, h] = rect;
  const scale = Math.max(1, Math.min(2, PAGE.w / w, PAGE.h / h));
  const clamp = (v: number, view: number, size: number) => Math.max(view / 2, Math.min(size - view / 2, v));
  return { scale, x: clamp(x + w / 2, PAGE.w / scale, PAGE.w), y: clamp(y + h / 2, PAGE.h / scale, PAGE.h) };
};

function build(id: string, title: string, look: Scene["look"], events: Event[]): Scene {
  const s: Scene = { id, title, look, length: 0, images: [], camera: [{ at: 0, ...frameOf(null) }], cursor: [{ at: 0, x: 900, y: 560 }], presses: [], steps: [], sites: [], sounds: [], drags: [] };
  let t = LEAD, keys = 0;
  const travel = (x: number, y: number) => {
    const from = s.cursor[s.cursor.length - 1];
    const d = Math.hypot(x - from.x, y - from.y);
    if (d > 2) {
      const dur = Math.round(Math.min(26, 10 + d / 42));
      s.cursor.push({ at: t, x: from.x, y: from.y }, { at: t + dur, x, y });
      t += dur + 3;
    }
  };
  for (const e of events) {
    if (e.t === "step") {
      const last = s.steps[s.steps.length - 1];
      if (last) { t = Math.max(t, last.at + MIN_STEP); s.sounds.push({ at: t, name: "step" }); }
      s.steps.push({ at: s.steps.length ? t : 0, text: e.text! });
    } else if (e.t === "site") s.sites.push({ at: s.images.length ? t : 0, text: e.text! });
    else if (e.t === "hold") t += Math.round(e.s! * FPS);
    else if (e.t === "ding" || e.t === "pop") s.sounds.push({ at: t, name: e.t });
    else if (e.t === "show") { s.images.push({ at: s.images.length ? t : 0, file: e.file! }); t += 10; }
    else if (e.t === "zoom") {
      const now = s.camera[s.camera.length - 1], next = frameOf(e.rect);
      if (Math.abs(now.scale - next.scale) + Math.abs(now.x - next.x) / 400 + Math.abs(now.y - next.y) / 400 > 0.02) {
        s.camera.push({ ...now, at: t }, { ...next, at: t + CAMERA_MOVE });
        t += CAMERA_MOVE - 2;
      }
    } else if (e.t === "click") {
      travel(e.x!, e.y!);
      s.presses.push(t); s.sounds.push({ at: t, name: "click" });
      s.images.push({ at: t + 4, file: e.file! });
      t += 17;
    } else if (e.t === "frames") {
      const step = e.kind === "type" ? 3 : 1;
      if (e.kind === "scroll") s.sounds.push({ at: t, name: "scroll" });
      e.files!.forEach((file, i) => {
        s.images.push({ at: t + i * step, file });
        if (e.kind === "type") s.sounds.push({ at: t + i * step, name: `key${keys++ % 3}` as Sound });
      });
      t += e.files!.length * step + 7;
    } else if (e.t === "drag") {
      const [x, y, w, h] = e.rect!;
      travel(x + w / 2, y + h / 2);
      s.presses.push(t); s.sounds.push({ at: t, name: "click" });
      const from = t + 5, to = from + 32;
      s.cursor.push({ at: from, x: x + w / 2, y: y + h / 2 }, { at: to, x: e.to![0], y: e.to![1] });
      s.drags.push({ from, to, rect: e.rect!, file: s.images[s.images.length - 1].file });
      s.images.push({ at: to, file: e.file! }); s.sounds.push({ at: to, name: "drop" });
      t = to + 14;
    }
  }
  s.length = Math.max(t, s.steps[s.steps.length - 1].at + MIN_STEP) + 16;
  return s;
}

export const SCENES: Scene[] = [
  build("channel", "Hubungkan channel", "blue", channel as Event[]),
  build("botfather", "Buat bot Telegram", "amber", botfather as Event[]),
  build("telegram", "Hubungkan Telegram", "blue", telegram as Event[]),
  build("inbox", "Satu inbox untuk semua", "green", inbox as Event[]),
  build("komentar", "Komentar jadi obrolan", "pink", komentar as Event[]),
  build("produk", "Katalog produk", "amber", produk as Event[]),
  build("pengetahuan", "Ajari AI toko Anda", "blue", pengetahuan as Event[]),
  build("flow", "Balasan otomatis", "green", [...flow, ...aktif] as Event[]),
  build("kontak", "Kontak dan opt-in", "pink", kontak as Event[]),
  build("broadcast", "Broadcast terjadwal", "amber", broadcast as Event[]),
  build("laporan", "Dashboard dan laporan", "blue", laporan as Event[]),
  build("paket", "Paket dan referral", "green", paket as Event[]),
];
export const INTRO = 170;
export const OUTRO = 220;
export const COVER = 16; // frames until a new chapter hides the previous one
export const TITLE = 62; // the title leaves here and the app window rises
export const HEAD = TITLE - LEAD + 6; // where the recording's own clock starts

export const starts = SCENES.reduce<number[]>((a, s, i) => [...a, i ? a[i - 1] + HEAD + SCENES[i - 1].length : INTRO], []);
export const OUTRO_AT = starts[starts.length - 1] + HEAD + SCENES[SCENES.length - 1].length;
export const TOTAL = OUTRO_AT + OUTRO;
