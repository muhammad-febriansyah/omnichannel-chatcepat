import { AbsoluteFill, Easing, Img, interpolate, staticFile, useCurrentFrame } from "remotion";
import { PAGE, SCENES, type Point, type Scene } from "./timeline";

const WIN = { x: 200, y: 44, w: 1520, h: 855 };
const K = WIN.w / PAGE.w;
const ease = Easing.bezier(0.45, 0, 0.15, 1);

/** Value of a keyframed track at this frame. */
function track<T extends { at: number }>(keys: T[], frame: number, field: keyof T): number {
  let i = 0;
  while (i < keys.length - 1 && keys[i + 1].at <= frame) i++;
  const a = keys[i], b = keys[i + 1];
  if (!b) return a[field] as number;
  return interpolate(frame, [a.at, b.at], [a[field] as number, b[field] as number], { easing: ease, extrapolateLeft: "clamp", extrapolateRight: "clamp" });
}

const Cursor = ({ x, y, press }: { x: number; y: number; press: number }) => (
  <>
    {press >= 0 && press < 14 && (
      <span style={{ position: "absolute", left: x - 34, top: y - 34, width: 68, height: 68, borderRadius: 99, border: "5px solid #2347fa", opacity: 1 - press / 14, transform: `scale(${0.3 + press / 14})` }} />
    )}
    <svg width={44} height={44} viewBox="0 0 24 24" style={{ position: "absolute", left: x - 7, top: y - 5, transform: `scale(${press >= -3 && press < 5 ? 0.84 : 1})`, transformOrigin: "6px 5px", filter: "drop-shadow(0 3px 5px rgba(15,13,90,.35))" }}>
      <path d="M4 2.5 20 12.2l-7.2 1.5-3.9 6.4z" fill="#15162b" stroke="#fff" strokeWidth={1.7} strokeLinejoin="round" />
    </svg>
  </>
);

export const Screen = ({ scene, index }: { scene: Scene; index: number }) => {
  const frame = useCurrentFrame();
  const cam = { x: track(scene.camera, frame, "x"), y: track(scene.camera, frame, "y"), scale: track(scene.camera, frame, "scale") };
  const zoom = cam.scale * K;
  const at = (p: Omit<Point, "at">) => ({ x: WIN.w / 2 + (p.x - cam.x) * zoom, y: WIN.h / 2 + (p.y - cam.y) * zoom });
  const pointer = { x: track(scene.cursor, frame, "x"), y: track(scene.cursor, frame, "y") };
  const image = scene.images.findLast((i) => i.at <= frame) ?? scene.images[0];
  const press = frame - (scene.presses.findLast((p) => p - 3 <= frame) ?? 1e9);
  const drag = scene.drags.find((d) => frame >= d.from && frame < d.to);
  const stepNo = Math.max(0, scene.steps.findLastIndex((s) => s.at <= frame));
  const step = scene.steps[stepNo];
  const enter = stepNo ? interpolate(frame - step.at, [0, 12], [0, 1], { extrapolateRight: "clamp", easing: Easing.out(Easing.cubic) }) : 1;
  const c = at(pointer);
  return (
    <AbsoluteFill style={{ background: scene.tint, color: scene.ink }}>
      <div style={{ position: "absolute", left: WIN.x, top: WIN.y, width: WIN.w, height: WIN.h, borderRadius: 24, overflow: "hidden", background: "#f6f8fe", boxShadow: "0 24px 60px -24px rgba(15,13,90,.35)" }}>
        <Img src={staticFile(image.file)} style={{ position: "absolute", width: PAGE.w * zoom, height: PAGE.h * zoom, left: WIN.w / 2 - cam.x * zoom, top: WIN.h / 2 - cam.y * zoom, maxWidth: "none" }} />
        {drag && (
          <div style={{ position: "absolute", left: c.x - (drag.rect[2] * zoom) / 2, top: c.y - (drag.rect[3] * zoom) / 2, width: drag.rect[2] * zoom, height: drag.rect[3] * zoom, borderRadius: 12, overflow: "hidden", boxShadow: "0 14px 30px -8px rgba(15,13,90,.4)", transform: "rotate(-2deg)" }}>
            <Img src={staticFile(drag.file)} style={{ position: "absolute", width: PAGE.w * zoom, height: PAGE.h * zoom, left: -drag.rect[0] * zoom, top: -drag.rect[1] * zoom, maxWidth: "none" }} />
          </div>
        )}
        <Cursor x={c.x} y={c.y} press={press} />
      </div>
      <div style={{ position: "absolute", left: WIN.x, right: 200, top: 926, height: 84, display: "flex", alignItems: "center", gap: 24 }}>
        <span style={{ width: 68, height: 68, borderRadius: 22, background: "#2347fa", color: "#fff", display: "grid", placeItems: "center", fontSize: 36, fontWeight: 700, flexShrink: 0, transform: `scale(${0.8 + 0.2 * enter})` }}>{stepNo + 1}</span>
        <span style={{ fontSize: 46, fontWeight: 600, letterSpacing: "-0.02em", opacity: enter, transform: `translateY(${(1 - enter) * 22}px)` }}>{step.text}</span>
      </div>
      <div style={{ position: "absolute", left: WIN.x, width: WIN.w, top: 1038, display: "flex", gap: 10 }}>
        {SCENES.map((s, i) => (
          <span key={s.id} style={{ flex: 1, height: 8, borderRadius: 9, background: "rgba(255,255,255,.75)", overflow: "hidden" }}>
            <span style={{ display: "block", height: "100%", borderRadius: 9, background: "#2347fa", width: `${i < index ? 100 : i > index ? 0 : Math.min(100, (frame / scene.length) * 100)}%` }} />
          </span>
        ))}
      </div>
    </AbsoluteFill>
  );
};
