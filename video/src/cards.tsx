import { AbsoluteFill, Easing, Img, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { AtSign, BarChart3, Bot, CreditCard, Megaphone, MessageCircle, MessagesSquare, Plug, ShoppingBag, Users, Workflow, type LucideIcon } from "lucide-react";
import PATHS from "./channels.json";
import { Sfx } from "./Demo";
import { CARD, CARD_IN, type Scene } from "./timeline";

const BADGE: Record<keyof typeof PATHS, string> = {
  wa_official: "#25d366",
  instagram: "radial-gradient(circle at 30% 110%,#fdf497 0%,#fd5949 45%,#d6249f 60%,#285aeb 90%)",
  facebook: "#1877f2",
  telegram: "#229ed9",
};
type Channel = keyof typeof PATHS;
const Badge = ({ type, size }: { type: Channel; size: number }) => (
  <span style={{ width: size, height: size, borderRadius: size * 0.3, background: BADGE[type], display: "grid", placeItems: "center", flexShrink: 0 }}>
    <svg viewBox="0 0 24 24" width={size * 0.56} height={size * 0.56} fill="#fff"><path d={PATHS[type]} /></svg>
  </span>
);

const ICONS: Record<string, LucideIcon> = { channel: Plug, inbox: MessagesSquare, komentar: AtSign, produk: ShoppingBag, pengetahuan: Bot, flow: Workflow, kontak: Users, broadcast: Megaphone, laporan: BarChart3, paket: CreditCard };
const DEEP = ["#2347fa", "#0f8a55", "#d62a68", "#ffb648"];

export const ChapterCard = ({ scene, index }: { scene: Scene; index: number }) => {
  const frame = useCurrentFrame();
  const inOut = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
  const y = frame < CARD / 2
    ? interpolate(frame, [0, CARD_IN], [100, 0], { ...inOut, easing: Easing.out(Easing.cubic) })
    : interpolate(frame, [CARD - 12, CARD], [0, -100], { ...inOut, easing: Easing.in(Easing.cubic) });
  const rise = (d: number) => interpolate(frame, [d, d + 14], [1, 0], { ...inOut, easing: Easing.out(Easing.cubic) });
  const Icon = ICONS[scene.id] ?? MessageCircle;
  const bg = DEEP[index % 4], ink = index % 4 === 3 ? "#23263f" : "#fff";
  return (
    <AbsoluteFill style={{ transform: `translateY(${y}%)`, background: bg, color: ink, justifyContent: "center", paddingLeft: 200 }}>
      <Icon size={132} strokeWidth={1.7} style={{ opacity: 1 - rise(5), transform: `translateY(${rise(5) * 50}px)` }} />
      <div style={{ marginTop: 44, fontSize: 132, fontWeight: 600, letterSpacing: "-0.04em", lineHeight: 1.08, opacity: 1 - rise(8), transform: `translateY(${rise(8) * 60}px)` }}>{scene.title}</div>
    </AbsoluteFill>
  );
};

const BUBBLES: { type: Channel; name: string; text: string; x: number; y: number; at: number }[] = [
  { type: "wa_official", name: "Rina", text: "Tas kanvas masih ada?", x: 150, y: 150, at: 8 },
  { type: "instagram", name: "Hendra", text: "Harganya berapa kak?", x: 1280, y: 120, at: 20 },
  { type: "facebook", name: "Maya", text: "Buka sampai jam berapa?", x: 210, y: 770, at: 32 },
  { type: "telegram", name: "Agus", text: "Bisa bayar pakai QRIS?", x: 1230, y: 800, at: 44 },
];
const GATHER = 78;

/** Four questions arrive, then all of them go into the logo. */
export const Intro = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const title = (d: number) => spring({ frame: frame - GATHER - d, fps, config: { damping: 200 }, durationInFrames: 22 });
  const logo = spring({ frame: frame - GATHER - 8, fps, config: { damping: 13, stiffness: 150 } });
  return (
    <AbsoluteFill style={{ background: "#0f0d5a", color: "#fff" }}>
      {BUBBLES.map((b, i) => {
        const pop = spring({ frame: frame - b.at, fps, config: { damping: 14, stiffness: 170 } });
        const go = interpolate(frame, [GATHER - 8 + i * 3, GATHER + 10 + i * 3], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.in(Easing.cubic) });
        const dx = (960 - (b.x + 280)) * go, dy = (400 - (b.y + 74)) * go;
        return (
          <div key={b.type} style={{ position: "absolute", left: b.x, top: b.y, width: 560, display: "flex", gap: 24, alignItems: "center", padding: 28, borderRadius: 34, background: "#fff", color: "#23263f", transform: `translate(${dx}px,${dy}px) scale(${pop * (1 - go * 0.92)})`, opacity: go >= 1 ? 0 : 1 }}>
            <Badge type={b.type} size={84} />
            <span><b style={{ display: "block", fontSize: 28, fontWeight: 700 }}>{b.name}</b><span style={{ fontSize: 31, fontWeight: 500 }}>{b.text}</span></span>
          </div>
        );
      })}
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center" }}>
        <div style={{ width: 190, height: 190, borderRadius: 56, background: "#fff", display: "grid", placeItems: "center", transform: `scale(${logo})` }}><Img src={staticFile("brand/icon.png")} style={{ width: 128 }} /></div>
        {["Semua chat pelanggan", "di satu tempat"].map((line, i) => (
          <div key={line} style={{ marginTop: i ? 0 : 52, fontSize: 104, fontWeight: 600, letterSpacing: "-0.04em", lineHeight: 1.14, color: i ? "#ffcb66" : "#fff", opacity: title(14 + i * 5), transform: `translateY(${(1 - title(14 + i * 5)) * 50}px)` }}>{line}</div>
        ))}
      </AbsoluteFill>
      {BUBBLES.map((b) => <Sfx key={b.type} at={b.at} name="pop" volume={0.8} />)}
      <Sfx at={GATHER - 6} name="whoosh" volume={0.8} />
      <Sfx at={GATHER + 12} name="ding" volume={0.8} />
    </AbsoluteFill>
  );
};

export const Outro = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const wipe = interpolate(frame, [0, 14], [100, 0], { extrapolateRight: "clamp", easing: Easing.out(Easing.cubic) });
  const up = (d: number) => spring({ frame: frame - d, fps, config: { damping: 200 }, durationInFrames: 24 });
  const rise = (d: number) => ({ opacity: up(d), transform: `translateY(${(1 - up(d)) * 50}px)` });
  return (
    <AbsoluteFill style={{ background: "#0f0d5a", color: "#fff", transform: `translateY(${wipe}%)`, overflow: "hidden" }}>
      <span style={{ position: "absolute", right: 60, bottom: -190, width: 960, height: 960, borderRadius: 999, background: "#211e80", transform: `scale(${up(4)})` }} />
      <Img src={staticFile("brand/santai.png")} style={{ position: "absolute", right: 170, bottom: 0, height: 940, transform: `translateY(${(1 - up(8)) * 120}px)`, opacity: up(8) }} />
      <div style={{ position: "absolute", left: 160, top: 0, bottom: 0, display: "flex", flexDirection: "column", justifyContent: "center", alignItems: "flex-start" }}>
        <Img src={staticFile("brand/logo-white.png")} style={{ width: 360, ...rise(10) }} />
        <div style={{ marginTop: 60, fontSize: 112, fontWeight: 600, letterSpacing: "-0.04em", lineHeight: 1.12, ...rise(16) }}>Toko tutup,<br /><span style={{ color: "#ffcb66" }}>chat tetap dibalas</span></div>
        <div style={{ marginTop: 60, display: "flex", alignItems: "center", gap: 32, ...rise(28) }}>
          <span style={{ background: "#fff", color: "#2347fa", borderRadius: 99, padding: "26px 48px", fontSize: 42, fontWeight: 700 }}>Coba gratis</span>
          <span style={{ fontSize: 46, fontWeight: 600 }}>chatcepat.id</span>
        </div>
      </div>
      <Sfx at={0} name="whoosh" volume={0.7} />
      <Sfx at={14} name="finish" volume={0.9} />
    </AbsoluteFill>
  );
};
