import { AbsoluteFill, Easing, Img, interpolate, random, spring, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { BadgePercent, BarChart3, BookOpen, Bot, CalendarClock, CreditCard, Crown, Gift, Heart, KeyRound, Lightbulb, Megaphone, MessageCircle, MessageCircleQuestion, MessagesSquare, PieChart, QrCode, Send, Tag, TrendingUp, UserCheck, Users, Workflow, Zap, type LucideIcon } from "lucide-react";
import { Backdrop, LOOKS } from "./Backdrop";
import { Badge, type Channel } from "./cards";
import { COVER, HEAD, LEAD, PAGE, SCENES, TITLE, type Point, type Scene } from "./timeline";

const BAR = 46;
const WIN = { x: 230, y: 34, w: 1460, h: 821 };
const K = WIN.w / PAGE.w;
const ease = Easing.bezier(0.45, 0, 0.15, 1);
const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

/** Value of a keyframed track at this frame. */
function track<T extends { at: number }>(keys: T[], frame: number, field: keyof T): number {
  let i = 0;
  while (i < keys.length - 1 && keys[i + 1].at <= frame) i++;
  const a = keys[i], b = keys[i + 1];
  if (!b) return a[field] as number;
  return interpolate(frame, [a.at, b.at], [a[field] as number, b[field] as number], { easing: ease, ...clamp });
}

/** A chat bubble that grows from the bottom left until it covers the frame. */
export const bubblePath = (p: number) => {
  const r = 60 + p * 2300, x = 260 + p * 700, y = 900 - p * 360;
  return `path("M ${x - r} ${y} A ${r} ${r} 0 1 1 ${x} ${y + r} L ${x - r} ${y + r} Z")`;
};

type Prop = { icon: LucideIcon; color: string } | { channel: Channel } | { img: string };
const PROPS: Record<string, Prop[]> = {
  channel: [{ channel: "wa_official" }, { channel: "facebook" }, { channel: "telegram" }, { channel: "instagram" }],
  botfather: [{ channel: "telegram" }, { icon: Bot, color: "#2347fa" }, { icon: KeyRound, color: "#e07f0a" }, { icon: Send, color: "#0c8a55" }],
  telegram: [{ channel: "telegram" }, { icon: KeyRound, color: "#e07f0a" }, { icon: MessagesSquare, color: "#2347fa" }, { icon: UserCheck, color: "#0c8a55" }],
  inbox: [{ channel: "wa_official" }, { icon: MessagesSquare, color: "#2347fa" }, { icon: UserCheck, color: "#d8306f" }, { channel: "facebook" }],
  komentar: [{ channel: "facebook" }, { icon: Heart, color: "#d8306f" }, { icon: MessageCircle, color: "#0c8a55" }, { icon: Send, color: "#2347fa" }],
  produk: [{ img: "shop/tas-cokelat.png" }, { img: "shop/tas-biru.png" }, { img: "shop/tas-hijau.png" }, { img: "shop/tas-hitam.png" }],
  pengetahuan: [{ icon: Bot, color: "#2347fa" }, { icon: MessageCircleQuestion, color: "#d8306f" }, { icon: Lightbulb, color: "#e07f0a" }, { icon: BookOpen, color: "#0c8a55" }],
  flow: [{ icon: Workflow, color: "#0c8a55" }, { icon: Zap, color: "#e07f0a" }, { icon: Bot, color: "#2347fa" }, { icon: Send, color: "#d8306f" }],
  kontak: [{ icon: Users, color: "#2347fa" }, { icon: Tag, color: "#0c8a55" }, { icon: QrCode, color: "#d8306f" }, { icon: UserCheck, color: "#e07f0a" }],
  broadcast: [{ icon: Megaphone, color: "#d8306f" }, { icon: CalendarClock, color: "#2347fa" }, { channel: "wa_official" }, { icon: Tag, color: "#0c8a55" }],
  laporan: [{ icon: BarChart3, color: "#2347fa" }, { icon: TrendingUp, color: "#0c8a55" }, { icon: PieChart, color: "#d8306f" }, { icon: MessagesSquare, color: "#e07f0a" }],
  paket: [{ icon: Crown, color: "#e07f0a" }, { icon: Gift, color: "#d8306f" }, { icon: CreditCard, color: "#2347fa" }, { icon: BadgePercent, color: "#0c8a55" }],
};
// Where each one sits beside the title, and where it floats beside the window.
const SPOTS = [
  { x: 1310, y: 330, size: 290, turn: -9, tx: 112, ty: 210, ts: 138 },
  { x: 1625, y: 440, size: 230, turn: 10, tx: 1808, ty: 170, ts: 128 },
  { x: 1340, y: 700, size: 220, turn: 7, tx: 1804, ty: 640, ts: 146 },
  { x: 1650, y: 760, size: 260, turn: -7, tx: 116, ty: 610, ts: 126 },
];

const Floating = ({ prop, i, frame }: { prop: Prop; i: number; frame: number }) => {
  const { fps } = useVideoConfig();
  const s = SPOTS[i];
  const pop = spring({ frame: frame - 12 - i * 4, fps, config: { damping: 12, stiffness: 150 } });
  const move = interpolate(frame, [TITLE - 8 + i * 2, TITLE + 18 + i * 2], [0, 1], { easing: ease, ...clamp });
  const size = s.size + (s.ts - s.size) * move;
  const x = s.x + (s.tx - s.x) * move, y = s.y + (s.ty - s.y) * move + Math.sin(frame / 26 + i * 1.7) * 9;
  const shadow = "0 26px 40px -14px rgba(8,8,40,.45)";
  return (
    <div style={{ position: "absolute", left: x - size / 2, top: y - size / 2, width: size, height: size, transform: `scale(${pop}) rotate(${s.turn + Math.sin(frame / 34 + i) * 3}deg)` }}>
      {"img" in prop ? (
        <Img src={staticFile(prop.img)} style={{ width: "100%", height: "128%", marginTop: "-14%", objectFit: "contain", filter: "drop-shadow(0 20px 18px rgba(80,40,0,.38))" }} />
      ) : "channel" in prop ? (
        <span style={{ display: "block", borderRadius: size * 0.3, boxShadow: `0 0 0 ${size * 0.045}px #fff, ${shadow}` }}><Badge type={prop.channel} size={size} /></span>
      ) : (
        <span style={{ width: size, height: size, borderRadius: size * 0.3, background: "#fff", boxShadow: shadow, display: "grid", placeItems: "center" }}><prop.icon size={size * 0.54} color={prop.color} strokeWidth={2} /></span>
      )}
    </div>
  );
};

const Title = ({ scene, index, frame }: { scene: Scene; index: number; frame: number }) => {
  const { fps } = useVideoConfig();
  const out = interpolate(frame, [TITLE - 12, TITLE], [0, 1], { easing: Easing.in(Easing.cubic), ...clamp });
  const look = LOOKS[scene.look];
  if (out === 1) return null;
  const words = scene.title.split(" ");
  return (
    <div style={{ position: "absolute", left: 150, top: 0, bottom: 0, width: 1000, display: "flex", flexDirection: "column", justifyContent: "center", color: look.ink, opacity: 1 - out, transform: `translateX(${-out * 160}px)` }}>
      <span style={{ fontSize: 44, fontWeight: 600, color: look.accent, opacity: spring({ frame: frame - 10, fps, config: { damping: 200 } }) }}>Bagian {index + 1} dari {SCENES.length}</span>
      <div style={{ marginTop: 20, fontSize: 142, fontWeight: 700, letterSpacing: "-0.045em", lineHeight: 1.04, display: "flex", flexWrap: "wrap", columnGap: 34 }}>
        {words.map((w, i) => {
          const up = spring({ frame: frame - 12 - i * 4, fps, config: { damping: 15, stiffness: 140 } });
          return <span key={i} style={{ overflow: "hidden", paddingBottom: 26, marginBottom: -26 }}><span style={{ display: "inline-block", transform: `translateY(${(1 - up) * 115}%) rotate(${(1 - up) * 6}deg)` }}>{w}</span></span>;
        })}
      </div>
    </div>
  );
};

/** The step text arrives like a chat message: typing dots, then the words. */
const Caption = ({ scene, frame }: { scene: Scene; frame: number }) => {
  const { fps } = useVideoConfig();
  const no = Math.max(0, scene.steps.findLastIndex((s) => s.at <= frame));
  const t = frame - (no ? scene.steps[no].at : LEAD - 4);
  if (t < 0) return null;
  const DOTS = 11;
  const typing = t < DOTS;
  const pop = spring({ frame: typing ? t : t - DOTS, fps, config: { damping: 14, stiffness: 190 } });
  const shell = { position: "absolute", left: 104, bottom: 0, background: "#fff", color: "#1c1d33", borderRadius: "38px 38px 38px 10px", boxShadow: "0 18px 34px -12px rgba(8,8,40,.4)", transformOrigin: "0% 100%", height: 92, display: "flex", alignItems: "center", whiteSpace: "nowrap" } as const;
  return (
    <div style={{ position: "absolute", left: WIN.x, top: 942, width: 1100, height: 92 }}>
      <span style={{ position: "absolute", left: 0, bottom: 0, width: 88, height: 88, borderRadius: 99, background: "#fff", display: "grid", placeItems: "center", boxShadow: "0 18px 34px -12px rgba(8,8,40,.4)", transform: `scale(${no ? 1 + 0.12 * Math.max(0, 1 - t / 10) : pop})` }}>
        <Img src={staticFile("brand/icon.png")} style={{ width: 62 }} />
      </span>
      {typing ? (
        <div style={{ ...shell, padding: "0 34px", gap: 12, transform: `scale(${pop})` }}>
          {[0, 1, 2].map((i) => <span key={i} style={{ width: 17, height: 17, borderRadius: 99, background: "#9aa0bd", transform: `translateY(${Math.sin((t - i * 2.4) / 2.2) * 7}px)` }} />)}
        </div>
      ) : (
        <div style={{ ...shell, padding: "0 42px 0 20px", gap: 22, transform: `scale(${0.72 + 0.28 * pop})` }}>
          <span style={{ width: 56, height: 56, borderRadius: 99, background: "#2347fa", color: "#fff", display: "grid", placeItems: "center", fontSize: 31, fontWeight: 700 }}>{no + 1}</span>
          <span style={{ fontSize: 43, fontWeight: 600, letterSpacing: "-0.02em" }}>
            {scene.steps[no].text.split(" ").map((w, i) => <span key={i} style={{ opacity: interpolate(t - DOTS, [i * 1.6, i * 1.6 + 5], [0, 1], clamp) }}>{w} </span>)}
          </span>
        </div>
      )}
    </div>
  );
};

const Chapters = ({ index, done }: { index: number; done: number }) => {
  const { ink } = LOOKS[SCENES[index].look];
  return (
    <div style={{ position: "absolute", right: 1920 - WIN.x - WIN.w, top: 981, display: "flex", gap: 8, alignItems: "center" }}>
      {SCENES.map((s, i) => (
        <span key={s.id} style={{ width: i === index ? 60 : 13, height: 13, borderRadius: 99, background: ink === "#fff" ? "rgba(255,255,255,.34)" : "rgba(43,26,0,.24)", overflow: "hidden" }}>
          <span style={{ display: "block", height: "100%", borderRadius: 99, background: ink, width: `${i < index ? 100 : i > index ? 0 : done * 100}%` }} />
        </span>
      ))}
    </div>
  );
};

const CONFETTI = ["#ffcb66", "#2347fa", "#25d366", "#ff6b9d", "#fff", "#229ed9"];
/** Two bursts from the lower corners of the window when a chapter reaches its result. */
const Confetti = ({ t, seed }: { t: number; seed: string }) => t < 0 || t > 62 ? null : (
  <>
    {Array.from({ length: 56 }, (_, i) => {
      const r = (k: string) => random(`${seed}${k}${i}`);
      const side = i % 2 ? 1 : -1;
      const vx = -side * (6 + r("x") * 17), vy = -(20 + r("y") * 19);
      const x = 960 + side * 740 + vx * t * 0.92, y = 880 + vy * t + 0.52 * t * t;
      return <span key={i} style={{ position: "absolute", left: x, top: y, width: 14 + r("w") * 12, height: i % 3 ? 11 : 20, borderRadius: i % 3 ? 3 : 99, background: CONFETTI[i % 6], opacity: interpolate(t, [44, 62], [1, 0], clamp), transform: `rotate(${r("r") * 360 + t * (r("s") * 22 - 11)}deg) scaleY(${Math.cos(t / 4 + i)})` }} />;
    })}
  </>
);

const Cursor = ({ x, y, press }: { x: number; y: number; press: number }) => (
  <>
    {press >= 0 && [0, 5].map((d) => press >= d && press < d + 15 && (
      <span key={d} style={{ position: "absolute", left: x - 46, top: y - 46, width: 92, height: 92, borderRadius: 99, border: "6px solid #2347fa", background: d ? "none" : "rgba(35,71,250,.22)", opacity: 1 - (press - d) / 15, transform: `scale(${0.25 + (press - d) / 14})` }} />
    ))}
    <svg width={56} height={56} viewBox="0 0 24 24" style={{ position: "absolute", left: x - 9, top: y - 6, transform: `scale(${press >= -3 && press < 5 ? 0.8 : 1})`, transformOrigin: "8px 6px", filter: "drop-shadow(0 5px 7px rgba(15,13,90,.4))" }}>
      <path d="M4 2.5 20 12.2l-7.2 1.5-3.9 6.4z" fill="#15162b" stroke="#fff" strokeWidth={1.7} strokeLinejoin="round" />
    </svg>
  </>
);

const AppWindow = ({ scene, frame }: { scene: Scene; frame: number }) => {
  const { fps } = useVideoConfig();
  const cam = { x: track(scene.camera, frame, "x"), y: track(scene.camera, frame, "y"), scale: track(scene.camera, frame, "scale") };
  const zoom = cam.scale * K;
  const at = (p: Omit<Point, "at">) => ({ x: WIN.w / 2 + (p.x - cam.x) * zoom, y: WIN.h / 2 + (p.y - cam.y) * zoom });
  const pointer = at({ x: track(scene.cursor, frame, "x"), y: track(scene.cursor, frame, "y") });
  const image = scene.images.findLast((i) => i.at <= frame) ?? scene.images[0];
  const press = frame - (scene.presses.findLast((p) => p - 3 <= frame) ?? 1e9);
  const drag = scene.drags.find((d) => frame >= d.from && frame < d.to);
  const rise = spring({ frame: frame - (LEAD - 18), fps, config: { damping: 17, stiffness: 95 } });
  // The window leans a little towards whatever the camera looks at.
  const lean = Math.min(1, cam.scale - 1) * 2.4;
  const tiltY = ((cam.x - PAGE.w / 2) / (PAGE.w / 2)) * -lean, tiltX = ((cam.y - PAGE.h / 2) / (PAGE.h / 2)) * lean;
  return (
    <div style={{ position: "absolute", left: WIN.x, top: WIN.y, width: WIN.w, height: WIN.h + BAR, borderRadius: 26, overflow: "hidden", background: "#fff", boxShadow: "0 50px 90px -30px rgba(6,6,40,.62), 0 12px 26px -10px rgba(6,6,40,.35)", transform: `perspective(2600px) translateY(${(1 - rise) * 1150}px) rotateX(${(1 - rise) * 26 + tiltX}deg) rotateY(${tiltY}deg) scale(${0.86 + 0.14 * rise})` }}>
      <div style={{ height: BAR, display: "flex", alignItems: "center", paddingLeft: 22, gap: 10, background: "#eef1fa" }}>
        {["#ff6a5e", "#ffbf3c", "#2bc84c"].map((c) => <span key={c} style={{ width: 15, height: 15, borderRadius: 99, background: c }} />)}
        <span style={{ position: "absolute", left: "50%", transform: "translateX(-50%)", background: "#fff", borderRadius: 99, padding: "4px 56px", fontSize: 19, fontWeight: 600, color: "#5a5f7d" }}>{scene.sites.findLast((s) => s.at <= frame)?.text ?? "chatcepat.id"}</span>
      </div>
      <div style={{ position: "absolute", left: 0, top: BAR, width: WIN.w, height: WIN.h, overflow: "hidden", background: "#f6f8fe" }}>
        <Img src={staticFile(image.file)} style={{ position: "absolute", width: PAGE.w * zoom, height: PAGE.h * zoom, left: WIN.w / 2 - cam.x * zoom, top: WIN.h / 2 - cam.y * zoom, maxWidth: "none" }} />
        {drag && (
          <div style={{ position: "absolute", left: pointer.x - (drag.rect[2] * zoom) / 2, top: pointer.y - (drag.rect[3] * zoom) / 2, width: drag.rect[2] * zoom, height: drag.rect[3] * zoom, borderRadius: 12, overflow: "hidden", boxShadow: "0 22px 36px -8px rgba(15,13,90,.45)", transform: "rotate(-3deg) scale(1.06)" }}>
            <Img src={staticFile(drag.file)} style={{ position: "absolute", width: PAGE.w * zoom, height: PAGE.h * zoom, left: -drag.rect[0] * zoom, top: -drag.rect[1] * zoom, maxWidth: "none" }} />
          </div>
        )}
        <Cursor x={pointer.x} y={pointer.y} press={press} />
      </div>
    </div>
  );
};

export const Chapter = ({ scene, index }: { scene: Scene; index: number }) => {
  const frame = useCurrentFrame();
  const own = frame - HEAD;
  const look = LOOKS[scene.look];
  const grow = (d: number) => interpolate(frame, [d, d + COVER - 4], [0, 1], { easing: Easing.in(Easing.cubic), ...clamp });
  const covered = frame >= COVER;
  const win = scene.sounds.findLast((s) => s.name === "ding")?.at ?? 1e9;
  return (
    <AbsoluteFill>
      {!covered && <AbsoluteFill style={{ background: look.accent, clipPath: bubblePath(grow(0)) }} />}
      <AbsoluteFill style={{ clipPath: covered ? undefined : bubblePath(grow(4)), opacity: frame < 4 ? 0 : 1 }}>
        <Backdrop look={look} frame={frame} />
        {PROPS[scene.id].map((p, i) => <Floating key={i} prop={p} i={i} frame={frame} />)}
        <Title scene={scene} index={index} frame={frame} />
        <AppWindow scene={scene} frame={own} />
        {own >= LEAD - 6 && <Chapters index={index} done={Math.min(1, own / scene.length)} />}
        <Caption scene={scene} frame={own} />
        <Confetti t={own - win} seed={scene.id} />
      </AbsoluteFill>
    </AbsoluteFill>
  );
};
