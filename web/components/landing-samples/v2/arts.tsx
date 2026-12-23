"use client";

/* Product views used inside the feature sections. Example shop, chats and numbers. */
import Image from "next/image";
import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Bot, Check, FileSpreadsheet, FileText, MessageCircle, MessagesSquare, Package, Send, UserRoundCheck, Zap, type LucideIcon } from "lucide-react";
import { ChannelBadge } from "@/components/app/channel-icon";
import { cn } from "@/lib/utils";
import { CHATS, SHOP } from "../content";
import { Bar, CountUp } from "./motion-kit";

export const soft = "text-[#5b5f7a]";
export const ring = "outline-none focus-visible:ring-2 focus-visible:ring-[#2347fa] focus-visible:ring-offset-2";
const LOOK = {
  customer: "rounded-bl-md bg-[#eef2fd] text-[#23263f]",
  ai: "ml-auto rounded-br-md bg-[#2347fa] text-white",
  agent: "ml-auto rounded-br-md bg-[#101b4d] text-white",
};

/** White card on a tinted panel. */
const sheet = "w-full max-w-[440px] rounded-[20px] bg-white p-4 text-left text-[#23263f] sm:p-5";

export function Say({ from, name, children, className }: { from: keyof typeof LOOK; name?: string; children: React.ReactNode; className?: string }) {
  const who = name ?? (from === "ai" ? "AI Agent" : null);
  return (
    <div className={cn("w-fit max-w-[86%] rounded-[18px] px-4 py-2.5 text-[15px] leading-6", LOOK[from], className)}>
      {who && <p className="flex items-center gap-1.5 text-[13px] font-medium opacity-90">{from === "ai" ? <Bot className="size-3.5" /> : <UserRoundCheck className="size-3.5" />} {who}</p>}
      {children}
    </div>
  );
}

export function Bag({ className }: { className?: string }) {
  return (
    <span className={cn("flex shrink-0 items-center justify-center overflow-hidden bg-[#f1ebe3]", className)}>
      <Image src="/landing-samples/tas.png" alt="Tas kanvas cokelat" width={668} height={900} sizes="320px" className="h-[84%] w-auto object-contain" />
    </span>
  );
}

export function ProductRow() {
  return (
    <div className="flex items-center gap-3 rounded-2xl bg-white p-2.5 text-[#23263f]">
      <Bag className="size-16 rounded-xl" />
      <p className="text-[15px] font-semibold leading-5">Tas Kanvas Cokelat<span className={cn("mt-1 block text-sm font-normal", soft)}>Rp 189.000, stok 14</span></p>
    </div>
  );
}

export function AiArt() {
  const sources: [LucideIcon, string, string][] = [
    [FileSpreadsheet, "Katalog", "bg-[#d9f3e4] text-[#12804a]"],
    [FileText, "Garansi", "bg-[#ffe1ea] text-[#c9265e]"],
    [MessagesSquare, "Tanya jawab", "bg-[#e3eaff] text-[#2347fa]"],
  ];
  return (
    <div className={sheet}>
      <Say from="customer">Tas kanvas cokelat masih ada?</Say>
      <p className={cn("mb-2 mt-4 text-sm", soft)}>AI membaca data toko</p>
      <ul className="grid grid-cols-3 gap-2">
        {sources.map(([Icon, name, tone]) => (
          <li key={name} className="rounded-2xl bg-[#f6f8fe] p-2.5 text-[13px] font-medium leading-4 sm:p-3"><span className={cn("mb-2 grid size-9 place-items-center rounded-xl", tone)}><Icon className="size-5" /></span>{name}</li>
        ))}
      </ul>
      <Say from="ai" className="mt-4">Masih ada, Kak. Harganya Rp 189.000, stok 14. Mau dikirim ke mana?</Say>
    </div>
  );
}

export function CommentArt() {
  return (
    <div className={sheet}>
      <div className="flex items-start gap-4">
        <Bag className="h-32 w-28 rounded-2xl sm:h-36 sm:w-32" />
        <div className="min-w-0 flex-1 text-[15px] leading-5">
          <p className="flex items-center gap-2 font-semibold"><ChannelBadge type="instagram" size="lg" /> senjatas</p>
          <p className="mt-3"><span className="font-semibold">rina.w</span> Harganya berapa kak?</p>
          <p className={cn("mt-3 border-l border-[#dbe3fb] pl-3", soft)}><span className="font-semibold text-[#23263f]">senjatas</span> Detailnya sudah kami kirim lewat DM ya, Kak.</p>
        </div>
      </div>
      <p className={cn("my-4 flex items-center gap-3 text-sm before:h-px before:flex-1 before:bg-[#e5e9f2] after:h-px after:flex-1 after:bg-[#e5e9f2]", soft)}>Lanjut di DM</p>
      <Say from="ai" name="DM otomatis">Halo Kak Rina, tas kanvas cokelat Rp 189.000. Mau dikirim ke mana?</Say>
      <Say from="customer" className="mt-3">Ke Bandung, Kak</Say>
    </div>
  );
}

export function FlowArt() {
  const node = "flex w-full items-center gap-3 rounded-2xl bg-white p-3 text-[15px] font-semibold leading-5 text-[#23263f]";
  const tile = "grid size-10 shrink-0 place-items-center rounded-xl";
  const line = <span aria-hidden className="h-5 w-0.5 bg-[#93a8f6]" />;
  const ends: [LucideIcon, string, string][] = [
    [Package, "Kirim katalog", "bg-[#fff0d1] text-[#a86400]"],
    [Bot, "Tanya AI", "bg-[#e3eaff] text-[#2347fa]"],
    [UserRoundCheck, "Panggil tim", "bg-[#ffe1ea] text-[#c9265e]"],
  ];
  return (
    <div className="flex w-full max-w-[440px] flex-col items-center text-left">
      <div className={node}><span className={cn(tile, "bg-[#101b4d] text-white")}><Zap className="size-5" /></span><span><span className={cn("block text-[13px] font-normal", soft)}>Pelanggan mengetik</span>katalog</span></div>
      {line}
      <div className={node}><span className={cn(tile, "bg-[#d9f3e4] text-[#12804a]")}><MessageCircle className="size-5" /></span><span><span className={cn("block text-[13px] font-normal", soft)}>Bot bertanya</span>Halo Kak, mau dibantu apa?</span></div>
      {line}
      <span aria-hidden className="h-0.5 w-[calc(66.7%+3px)] bg-[#93a8f6]" />
      <ul className="grid w-full grid-cols-3 gap-2 sm:gap-3">
        {ends.map(([Icon, name, tone]) => (
          <li key={name} className="flex flex-col items-center">{line}<span className="flex h-full w-full flex-col items-center gap-2 rounded-2xl bg-white px-2 py-3 text-center text-sm font-semibold leading-5 text-[#23263f]"><span className={cn(tile, tone)}><Icon className="size-5" /></span>{name}</span></li>
        ))}
      </ul>
    </div>
  );
}

export function BroadcastArt() {
  const rows: [string, number, string][] = [["Diterima", 1176, "bg-[#2347fa]"], ["Dibaca", 854, "bg-[#6f8bff]"], ["Klik tombol", 213, "bg-[#ffb648]"]];
  return (
    <div className={sheet}>
      <p className="flex items-center gap-3 font-semibold leading-5"><ChannelBadge type="wa_official" size="lg" className="size-10 [&>svg]:size-5" /><span>Promo tas akhir bulan<span className={cn("block text-sm font-normal", soft)}>1.240 penerima yang setuju</span></span></p>
      <dl className="mt-5 grid gap-4">
        {rows.map(([label, n, tone]) => (
          <div key={label}>
            <div className="mb-1.5 flex items-baseline justify-between"><dt className={soft}>{label}</dt><dd className="text-lg font-semibold"><CountUp to={n} /></dd></div>
            <Bar value={(n / 1240) * 100} tone={tone} />
          </div>
        ))}
      </dl>
      <p className={cn("mt-5 flex gap-2 rounded-2xl bg-[#f6f8fe] p-3 text-sm leading-5", soft)}><Check className="size-5 shrink-0 text-[#12804a]" /> Balasan STOP langsung keluar dari daftar</p>
    </div>
  );
}

export function TeamArt() {
  return (
    <div className={sheet}>
      <div className="grid gap-3">
        <Say from="customer">Kalau ambil 200 pcs bisa harga khusus?</Say>
        <Say from="ai">Untuk harga grosir, saya teruskan ke tim penjualan ya.</Say>
        <p className={cn("flex items-center gap-3 text-sm before:h-px before:flex-1 before:bg-[#e5e9f2] after:h-px after:flex-1 after:bg-[#e5e9f2]", soft)}>Dina mengambil alih, bot berhenti</p>
        <Say from="agent" name="Dina">Halo, untuk 200 pcs penawarannya saya siapkan sekarang.</Say>
      </div>
    </div>
  );
}

const initials = (name: string) => name.split(" ").map((n) => n[0]).join("").slice(0, 2);

/** The inbox. Visitors can open every chat. */
export function InboxWindow() {
  const [open, setOpen] = useState(0);
  const chat = CHATS[open];
  return (
    <div className="grid overflow-hidden rounded-[24px] bg-white text-left md:h-[650px] xl:h-[580px] md:grid-cols-[300px_1fr] lg:rounded-[32px] xl:grid-cols-[330px_1fr_270px]">
      <div className="min-w-0 border-[#e9edf7] max-md:border-b md:border-r">
        <p className="flex items-baseline justify-between px-5 pb-2 pt-5 text-lg font-semibold">Inbox <span className={cn("text-sm font-normal", soft)}>{SHOP}</span></p>
        <ul className="flex gap-1 p-2 max-md:overflow-x-auto md:grid md:grid-cols-[minmax(0,1fr)]">
          {CHATS.map((c, i) => (
            <li key={c.name} className="max-md:w-[240px] max-md:shrink-0">
              <button type="button" aria-pressed={i === open} onClick={() => setOpen(i)} className={cn("flex w-full gap-3 rounded-2xl p-3 text-left transition-colors", ring, "focus-visible:ring-offset-0", i === open ? "bg-[#eef2fd]" : "hover:bg-[#f6f8fe]")}>
                <span className="relative grid size-11 shrink-0 place-items-center rounded-full bg-[#dfe6fd] text-sm font-semibold text-[#2347fa]">{initials(c.name)}<ChannelBadge type={c.type} className="absolute -bottom-1 -right-1 ring-2 ring-white" /></span>
                <span className="min-w-0 flex-1 text-[15px] leading-6">
                  <span className="flex justify-between gap-2 font-medium"><span className="truncate">{c.name}</span><span className={cn("shrink-0 text-[13px] font-normal", soft)}>{c.time}</span></span>
                  <span className={cn("block truncate text-sm", soft)}>{c.messages[c.messages.length - 1].text}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </div>
      <div className="flex min-h-[440px] min-w-0 flex-col">
        <div className="flex items-center justify-between gap-3 border-b border-[#e9edf7] px-5 py-3.5">
          <p className="flex min-w-0 items-center gap-3 font-semibold"><ChannelBadge type={chat.type} size="lg" /><span className="truncate">{chat.name}</span></p>
          <span className="flex shrink-0 items-center gap-2 rounded-full bg-[#eef2fd] px-3.5 py-1.5 text-sm font-medium">{chat.handler === "ai" ? <><Bot className="size-4 text-[#2347fa]" /> AI Agent</> : <><UserRoundCheck className="size-4 text-[#2347fa]" /> Dina</>}</span>
        </div>
        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={open} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }} className="flex flex-1 flex-col gap-3 p-5">
            {chat.messages.map((m) => (
              <Say key={m.text} from={m.from} name={m.from === "agent" ? "Dina" : undefined} className={m.product ? "pb-3" : undefined}>
                {m.text}
                {m.product && <div className="mt-2.5"><ProductRow /></div>}
              </Say>
            ))}
          </motion.div>
        </AnimatePresence>
        <p className={cn("m-4 mt-0 flex items-center justify-between rounded-full bg-[#f6f8fe] py-1.5 pl-5 pr-1.5 text-[15px]", soft)}>Tulis balasan <span className="grid size-9 place-items-center rounded-full bg-[#2347fa] text-white"><Send className="size-4" /></span></p>
      </div>
      <div className="hidden border-l border-[#e9edf7] p-5 xl:block">
        <span className="grid size-16 place-items-center rounded-full bg-[#dfe6fd] text-xl font-semibold text-[#2347fa]">{initials(chat.name)}</span>
        <p className="mt-3 text-lg font-semibold">{chat.name}</p>
        <dl className="mt-5 grid gap-4 text-[15px] leading-6">
          <div><dt className={cn("text-sm", soft)}>Masuk lewat</dt><dd className="font-medium">{chat.account}</dd></div>
          <div><dt className={cn("text-sm", soft)}>Status</dt><dd className="font-medium">{chat.status}</dd></div>
          <div><dt className={cn("text-sm", soft)}>Tag</dt><dd className="mt-1 flex flex-wrap gap-1.5">{chat.tags.length ? chat.tags.map((t) => <span key={t} className="rounded-full bg-[#eef2fd] px-3 py-0.5 text-sm">{t}</span>) : "Belum ada"}</dd></div>
        </dl>
      </div>
    </div>
  );
}
