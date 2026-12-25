import { AbsoluteFill } from "remotion";
import { AtSign, Bell, Gift, Heart, Image, MapPin, MessageCircle, Package, Send, ShoppingBag, Smile, Star, Store, Tag, Truck, type LucideIcon } from "lucide-react";

export type Look = { base: string; light: string; dark: string; ink: string; accent: string };
export const LOOKS: Record<"navy" | "blue" | "green" | "pink" | "amber", Look> = {
  navy: { base: "#14116b", light: "#2a26a8", dark: "#0a083f", ink: "#fff", accent: "#ffcb66" },
  blue: { base: "#2347fa", light: "#5b7bff", dark: "#142bb0", ink: "#fff", accent: "#ffcb66" },
  green: { base: "#0c8a55", light: "#22b377", dark: "#065a37", ink: "#fff", accent: "#ffe08a" },
  pink: { base: "#d8306f", light: "#f4659a", dark: "#97164a", ink: "#fff", accent: "#ffd9a0" },
  amber: { base: "#ffae2e", light: "#ffcf73", dark: "#e07f0a", ink: "#2b1a00", accent: "#2347fa" },
};

// Little drawings on a loose grid, like the wallpaper behind a chat.
const DOODLES: LucideIcon[] = [ShoppingBag, MessageCircle, Heart, Truck, Tag, Smile, Package, Send, Star, Store, Gift, Bell, MapPin, Image, AtSign];
const STEP = 176, COLS = 15, ROWS = 9;

export const Backdrop = ({ look, frame }: { look: Look; frame: number }) => (
  <AbsoluteFill style={{ background: `radial-gradient(1500px 1100px at 22% 8%, ${look.light} 0%, ${look.base} 52%, ${look.dark} 125%)`, overflow: "hidden" }}>
    {/* Three spare columns on the left are enough for the longest chapter. */}
    <div style={{ position: "absolute", left: -3 * STEP, top: -2 * STEP, transform: `translate(${frame * 0.3}px, ${frame * 0.16}px)` }}>
      {Array.from({ length: COLS * ROWS }, (_, i) => {
        const col = i % COLS, row = Math.floor(i / COLS), k = (col * 4 + row * 7) % 15;
        const Icon = DOODLES[k];
        return <Icon key={i} size={k % 3 ? 58 : 74} strokeWidth={1.7} color={look.ink} style={{ position: "absolute", left: col * STEP + (row % 2) * 88, top: row * STEP, opacity: 0.15, transform: `rotate(${((k * 37) % 50) - 25}deg)` }} />;
      })}
    </div>
  </AbsoluteFill>
);
