"use client";

/* Product views for the landing samples. Layout, labels and states follow the real app. */
import { useState } from "react";
import {
  BarChart3, Bot, Check, CheckCheck, FileSpreadsheet, FileText, Globe, Inbox, LayoutDashboard, ListChecks, MessageCircleReply,
  Package, Plug, Send, ShoppingBag, Sparkles, UserPlus, Users, Workflow, Zap, type LucideIcon,
} from "lucide-react";
import { ChannelBadge } from "@/components/app/channel-icon";
import { PLATFORM_ICON } from "@/lib/web-settings";
import { CHANNEL_META, initials, type ChannelType } from "@/lib/format";
import { cn } from "@/lib/utils";
import { CHATS, SHOP, TONES, type Chat, type Msg } from "./content";

export const ring = "outline-none focus-visible:ring-2 focus-visible:ring-[#3a56d4] focus-visible:ring-offset-2";
const line = "border-[#d8dfec]";
export const soft = "text-[#56607f]";

/* ---- Window with the app's sidebar ---- */

const NAV: { label: string; icon: LucideIcon; count?: number }[] = [
  { label: "Dashboard", icon: LayoutDashboard },
  { label: "Inbox", icon: Inbox, count: 3 },
  { label: "Kontak", icon: Users },
  { label: "Produk", icon: Package },
  { label: "Automation", icon: Workflow },
  { label: "Template Pesan", icon: FileText },
  { label: "Laporan", icon: BarChart3 },
  { label: "Channel", icon: Plug },
];

export function AppWindow({ active, children, className }: { active: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={cn("flex overflow-hidden rounded-2xl border bg-[#fbfcfe] text-brand-navy", line, className)}>
      <div aria-hidden className={cn("hidden w-[208px] shrink-0 flex-col border-r p-3 lg:flex", line)}>
        <div className="flex items-center gap-2.5 px-2 pb-4 pt-1">
          {/* eslint-disable-next-line @next/next/no-img-element -- small static mascot */}
          <img src={PLATFORM_ICON} alt="" className="size-8" />
          <span className="min-w-0 leading-tight">
            <span className="block truncate text-sm font-semibold">{SHOP}</span>
            <span className={cn("block text-xs", soft)}>4 channel aktif</span>
          </span>
        </div>
        <div className="flex flex-col gap-0.5">
          {NAV.map(({ label, icon: Icon, count }) => (
            <span key={label} className={cn("flex h-9 items-center gap-2.5 rounded-lg px-2.5 text-[13px] font-medium", label === active ? "bg-[#3a56d4] text-white" : soft)}>
              <Icon className="size-4 shrink-0" strokeWidth={1.75} />
              <span className="flex-1 truncate">{label}</span>
              {count && <span className="text-xs tabular-nums">{count}</span>}
            </span>
          ))}
        </div>
      </div>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

/* ---- Chat ---- */

/** The one product picture: a canvas tote drawn in the shop's colours. */
export function Tote({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 200 150" role="img" aria-label="Tas kanvas cokelat" className={className} preserveAspectRatio="xMidYMid slice">
      <rect width="200" height="150" fill="#efe6da" />
      <rect y="122" width="200" height="28" fill="#e2d5c4" />
      <ellipse cx="100" cy="127" rx="50" ry="5" fill="#c9b79f" />
      <path d="M76 58V40a24 24 0 0 1 48 0v18" fill="none" stroke="#6e4527" strokeWidth="6" strokeLinecap="round" />
      <path d="M58 56h84l6 66a5 5 0 0 1-5 5H57a5 5 0 0 1-5-5Z" fill="#94623b" />
      <path d="M58 56h84l1 11H57Z" fill="#7d5030" />
      <path d="M55 100h90l3 22a5 5 0 0 1-5 5H57a5 5 0 0 1-5-5Z" fill="#7d5030" />
      <path d="M58 104h84" stroke="#d9b58f" strokeWidth="1.2" strokeDasharray="4 3" />
      <rect x="86" y="76" width="28" height="15" rx="2" fill="#e9d6bf" />
      <path d="M91 83.5h18" stroke="#94623b" strokeWidth="1.6" />
    </svg>
  );
}

export function ProductCard() {
  return (
    <span className="mt-2 block w-[208px] overflow-hidden rounded-lg bg-[#fbfcfe]">
      <Tote className="block h-24 w-full" />
      <span className="block px-3 py-2.5 text-[13px] leading-5">
        <span className="block font-semibold">Tas Kanvas Cokelat</span>
        <span className={cn("block tabular-nums", soft)}>Rp 189.000, stok 14</span>
      </span>
    </span>
  );
}

export function Bubble({ m }: { m: Msg }) {
  const mine = m.from !== "customer";
  return (
    <div data-anim="bubble" className={cn("w-fit max-w-[84%] rounded-xl px-3 py-2 text-sm leading-5", mine ? "self-end rounded-br-sm bg-[#d6dff5]" : "self-start rounded-bl-sm border bg-[#fbfcfe]", !mine && line)}>
      {(mine || m.note) && (
        <span className={cn("mb-0.5 flex items-center gap-1.5 text-xs font-medium", mine ? "text-[#3a56d4]" : soft)}>
          {m.from === "ai" && <Bot className="size-3.5" />}
          {m.note ?? (m.from === "ai" ? "AI Agent" : "Dina")}
        </span>
      )}
      {m.text}
      {m.product && <ProductCard />}
      <span className={cn("mt-1 flex items-center justify-end gap-1 text-[11px] leading-4 tabular-nums", soft)}>
        {m.time}
        {mine && <CheckCheck className="size-3.5 text-[#3a56d4]" />}
      </span>
    </div>
  );
}

function Initials({ name, type, className }: { name: string; type?: ChannelType; className?: string }) {
  return (
    <span className="relative shrink-0">
      <span className={cn("grid size-9 place-items-center rounded-full bg-brand-navy text-xs font-medium text-white", className)}>{initials(name)}</span>
      {type && <ChannelBadge type={type} size="sm" className="absolute -bottom-0.5 -right-0.5 ring-2 ring-white" />}
    </span>
  );
}

const STATUS: Record<Chat["status"], string> = {
  Aktif: "bg-[#dde5f8] text-[#1d3bd1]",
  Menunggu: "bg-amber-50 text-amber-800",
  Selesai: "bg-emerald-50 text-emerald-800",
};

const CHANNEL_FILTERS: { label: string; type?: ChannelType }[] = [
  { label: "Semua" },
  { label: "WhatsApp", type: "wa_official" },
  { label: "Instagram", type: "instagram" },
  { label: "Facebook", type: "facebook" },
  { label: "Telegram", type: "telegram" },
];

/** Avatar, name, last message and status. Also used by the chats that fly into the inbox. */
export function ChatRow({ c }: { c: Chat }) {
  return (
    <>
      <Initials name={c.name} type={c.type} />
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline justify-between gap-2">
          <span className="truncate text-sm font-semibold">{c.name}</span>
          <span className={cn("shrink-0 text-xs tabular-nums", soft)}>{c.time}</span>
        </span>
        <span className={cn("mt-0.5 block truncate text-[13px]", soft)}>{c.messages[c.messages.length - 1].text}</span>
        <span className="mt-1.5 flex items-center justify-between">
          <span className={cn("rounded px-1.5 py-0.5 text-[11px] font-medium leading-4", STATUS[c.status])}>{c.status}</span>
          {c.unread && <span className="grid size-[18px] place-items-center rounded-full bg-[#3a56d4] text-[11px] font-medium text-white">{c.unread}</span>}
        </span>
      </span>
    </>
  );
}

/** Working inbox: filter by channel, open a chat, take it over from the AI. */
export function InboxScreen({ start = 0 }: { start?: number }) {
  const [filter, setFilter] = useState<ChannelType | undefined>();
  const [open, setOpen] = useState(CHATS[start].name);
  const [taken, setTaken] = useState<Record<string, boolean>>({});
  const list = CHATS.filter((c) => !filter || c.type === filter);
  const chat = CHATS.find((c) => c.name === open) ?? CHATS[0];
  const byAgent = taken[chat.name] ?? chat.handler === "agent";

  function pick(type?: ChannelType) {
    setFilter(type);
    const first = CHATS.find((c) => !type || c.type === type);
    if (first) setOpen(first.name);
  }

  return (
    <div className="flex flex-col md:h-[var(--inbox-h,600px)] md:flex-row">
      <div className={cn("flex shrink-0 flex-col border-b md:w-[288px] md:border-b-0 md:border-r", line)}>
        <div className="flex items-center justify-between px-4 pb-3 pt-4">
          <span className="font-semibold">Inbox</span>
          <span className={cn("text-xs", soft)}>2 belum dibaca</span>
        </div>
        <div role="group" aria-label="Saring menurut channel" className="flex gap-1.5 px-4 pb-3">
          {CHANNEL_FILTERS.map((f) => (
            <button
              key={f.label}
              type="button"
              aria-pressed={filter === f.type}
              aria-label={f.label}
              title={f.label}
              onClick={() => pick(f.type)}
              className={cn(
                "grid h-9 place-items-center rounded-lg border text-xs font-medium transition-colors",
                ring,
                f.type ? "flex-1" : "px-3",
                filter === f.type ? "border-[#3a56d4] bg-[#e3e9f8] text-[#3a56d4]" : cn("bg-[#fbfcfe] hover:bg-[#eaeef6]", line, soft),
              )}
            >
              {f.type ? <ChannelBadge type={f.type} size="sm" /> : f.label}
            </button>
          ))}
        </div>
        <ul className={cn("min-h-0 overflow-hidden border-t", line)}>
          {list.map((c, i) => (
            <li key={c.name} data-row className={cn(i > 2 && "hidden md:block")}>
              <button
                type="button"
                onClick={() => setOpen(c.name)}
                aria-pressed={c.name === chat.name}
                className={cn(
                  "flex w-full gap-3 border-b px-4 py-3 text-left transition-colors focus-visible:ring-inset focus-visible:ring-offset-0",
                  ring,
                  line,
                  c.name === chat.name ? "bg-[#e3e9f8]" : "hover:bg-[#eaeef6]",
                )}
              >
                <ChatRow c={c} />
              </button>
            </li>
          ))}
        </ul>
      </div>

      <div className="flex min-w-0 flex-1 flex-col">
        <div className={cn("flex min-h-16 items-center gap-3 border-b px-4 py-2.5", line)}>
          <Initials name={chat.name} type={chat.type} />
          <span className="min-w-0 flex-1 leading-tight">
            <span className="block truncate text-sm font-semibold">{chat.name}</span>
            <span className={cn("block truncate text-xs", soft)}>{byAgent ? "Ditangani Dina, bot diam" : "Dijawab AI Agent"}</span>
          </span>
          <button
            type="button"
            data-takeover
            onClick={() => setTaken((t) => ({ ...t, [chat.name]: !byAgent }))}
            className={cn("inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border px-3 text-[13px] font-medium transition-colors hover:bg-[#eaeef6]", ring, line)}
          >
            {byAgent ? <Bot className="size-4" /> : <UserPlus className="size-4" />}
            {byAgent ? "Kembalikan ke bot" : "Ambil alih"}
          </button>
        </div>
        <div key={chat.name} className="flex min-h-[320px] flex-1 flex-col justify-end gap-2.5 overflow-hidden bg-[#eaeef6] p-4 sm:px-6 [&>*]:shrink-0">
          {chat.messages.map((m) => (
            <Bubble key={m.text} m={m} />
          ))}
        </div>
        <div aria-hidden className={cn("flex items-center gap-2 border-t p-3", line)}>
          <span className={cn("flex h-10 flex-1 items-center rounded-lg border px-3 text-sm", line, soft)}>Tulis balasan</span>
          <span className="grid size-10 place-items-center rounded-lg bg-[#3a56d4] text-white">
            <Send className="size-4" />
          </span>
        </div>
      </div>

      <div data-details className={cn("hidden w-[216px] shrink-0 border-l p-5 xl:block", line)}>
        <Initials name={chat.name} className="size-14 text-base" />
        <p className="mt-3 font-semibold">{chat.name}</p>
        <dl className="mt-5 flex flex-col gap-4 text-[13px]">
          {[
            ["Channel", CHANNEL_META[chat.type].label.replace(/ Official$/, "")],
            ["Akun", chat.account],
            ["Telepon", chat.phone ?? "Belum ada"],
          ].map(([k, v]) => (
            <div key={k}>
              <dt className={soft}>{k}</dt>
              <dd className="mt-0.5 font-medium">{v}</dd>
            </div>
          ))}
          <div>
            <dt className={soft}>Tag</dt>
            <dd className="mt-1.5 flex flex-wrap gap-1.5">
              {chat.tags.length ? chat.tags.map((t) => <span key={t} className="rounded bg-[#e4e9f3] px-2 py-0.5 text-xs font-medium">{t}</span>) : <span className="font-medium">Belum ada</span>}
            </dd>
          </div>
        </dl>
      </div>
    </div>
  );
}

/* ---- Panels: one framed product view per capability ---- */

export function Panel({ title, note, children, className }: { title: string; note?: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={cn("overflow-hidden rounded-2xl border bg-[#fbfcfe] text-brand-navy", line, className)}>
      <div className={cn("flex min-h-12 items-center justify-between gap-4 border-b px-5 py-2.5", line)}>
        <span className="text-sm font-semibold">{title}</span>
        {note && <span className={cn("text-right text-xs", soft)}>{note}</span>}
      </div>
      {children}
    </div>
  );
}

export function CommentPanel() {
  return (
    <Panel title="Komentar di postingan" note="Instagram @senjatas">
      <div className="grid sm:grid-cols-[200px_1fr]">
        <Tote className="h-44 w-full sm:h-full" />
        <div className="flex flex-col gap-2.5 bg-[#eaeef6] p-5">
          <Bubble m={{ from: "customer", text: "Harganya berapa kak?", time: "09.20", note: "Komentar Rina" }} />
          <Bubble m={{ from: "ai", text: "Terima kasih, Kak Rina. Detailnya kami kirim lewat DM ya.", time: "09.20", note: "Balasan publik di komentar" }} />
          <Bubble m={{ from: "ai", text: "Halo Kak Rina, tas kanvasnya Rp 189.000. Mau lihat pilihan warnanya?", time: "09.20", note: "DM untuk komentar" }} />
        </div>
      </div>
    </Panel>
  );
}

const SOURCES: { icon: LucideIcon; name: string; note: string }[] = [
  { icon: FileSpreadsheet, name: "Katalog produk.xlsx", note: "48 produk" },
  { icon: FileText, name: "Aturan garansi.pdf", note: "3 halaman" },
  { icon: Globe, name: "Halaman FAQ website", note: "1 halaman" },
  { icon: ListChecks, name: "Tanya jawab", note: "32 jawaban" },
];

/** Pick a tone and see how the same answer changes. */
export function AiPanel() {
  const [tone, setTone] = useState(0);
  return (
    <Panel title="Asisten AI" note="Uji AI sebelum dipakai">
      <div className="p-5">
        <p className="text-[13px] font-medium">Sumber jawaban</p>
        <ul className="mt-2.5 grid gap-2 sm:grid-cols-2">
          {SOURCES.map(({ icon: Icon, name, note }) => (
            <li key={name} data-anim="node" className={cn("flex items-center gap-2.5 rounded-lg border px-3 py-2.5 text-[13px] leading-tight", line)}>
              <Icon className={cn("size-[18px] shrink-0", soft)} strokeWidth={1.75} />
              <span className="min-w-0">
                <span className="block truncate font-medium">{name}</span>
                <span className={cn("block text-xs", soft)}>{note}</span>
              </span>
            </li>
          ))}
        </ul>
        <p className="mt-5 text-[13px] font-medium">Gaya bahasa</p>
        <div role="group" aria-label="Pilih gaya bahasa" className="mt-2.5 flex flex-wrap gap-1.5">
          {TONES.map((t, i) => (
            <button
              key={t.label}
              type="button"
              aria-pressed={i === tone}
              onClick={() => setTone(i)}
              className={cn("h-9 rounded-lg border px-3 text-[13px] font-medium transition-colors", ring, i === tone ? "border-[#3a56d4] bg-[#e3e9f8] text-[#3a56d4]" : cn("hover:bg-[#eaeef6]", line))}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>
      <div aria-live="polite" className={cn("flex min-h-[172px] flex-col gap-2.5 border-t bg-[#eaeef6] p-5", line)}>
        <Bubble m={{ from: "customer", text: "Tas kanvasnya masih ada?", time: "09.22" }} />
        <Bubble m={{ from: "ai", text: TONES[tone].sample, time: "09.22" }} />
      </div>
    </Panel>
  );
}

function Node({ icon: Icon, color, title, text }: { icon: LucideIcon; color: string; title: string; text: string }) {
  return (
    <div data-anim="node" className={cn("flex items-start gap-2.5 rounded-xl border bg-[#fbfcfe] p-3", line)}>
      <span className="grid size-8 shrink-0 place-items-center rounded-lg text-white" style={{ background: color }}>
        <Icon className="size-4" />
      </span>
      <span className="min-w-0 text-[13px] leading-[18px]">
        <span className="block font-semibold">{title}</span>
        <span className={cn("block", soft)}>{text}</span>
      </span>
    </div>
  );
}

const stem = <span aria-hidden className="mx-auto block h-5 w-px bg-[#aab4d4]" />;

export function FlowPanel() {
  const branches = [
    { on: "Lihat katalog", node: { icon: ShoppingBag, color: "#0284c7", title: "Kirim Katalog", text: "Foto dan harga produk aktif" } },
    { on: "Tanya dulu", node: { icon: Sparkles, color: "#7c3aed", title: "AI Agent", text: "Jawab dari pengetahuan toko" } },
    { on: "Bicara dengan CS", node: { icon: UserPlus, color: "#059669", title: "Alihkan ke Agen", text: "Masuk ke inbox tim" } },
  ];
  return (
    <Panel title="Flow: komentar jadi pesanan" note="Aktif di @senjatas">
      <div className="bg-[#eaeef6] bg-[radial-gradient(#cfd7e7_1px,transparent_1px)] p-5 [background-size:16px_16px]">
        <div className="mx-auto max-w-[280px]">
          <Node icon={Zap} color="#d97706" title="Pemicu" text="Komentar berisi “harga” atau “order”" />
          {stem}
          <Node icon={MessageCircleReply} color="#c13584" title="Balas Komentar" text="“Cek DM ya, Kak”" />
          {stem}
          <Node icon={ListChecks} color="#4f46e5" title="Menu Pilihan" text="Kirim DM dengan tiga pilihan" />
          {stem}
        </div>
        <div className="relative grid gap-3 sm:grid-cols-3">
          <span aria-hidden className="absolute left-[16.7%] right-[16.7%] top-0 hidden h-px bg-[#aab4d4] sm:block" />
          {branches.map((b) => (
            <div key={b.on} className="flex flex-col">
              <span aria-hidden className="mx-auto hidden h-3 w-px bg-[#aab4d4] sm:block" />
              <span className="mb-2 self-start rounded bg-brand-navy px-2 py-1 text-xs font-medium text-white sm:self-center">{b.on}</span>
              <Node {...b.node} />
            </div>
          ))}
        </div>
      </div>
    </Panel>
  );
}

export function BroadcastPanel() {
  const rows = [
    ["Penerima", 1240],
    ["Terkirim", 1202],
    ["Diterima", 1176],
    ["Dibaca", 854],
    ["Klik tombol", 213],
  ] as const;
  return (
    <Panel title="Promo akhir pekan" note="Sabtu, 09.00 WIB">
      <div className="grid sm:grid-cols-[1fr_224px]">
        <div className="p-5">
          <table className="w-full text-[13px]">
            <caption className="sr-only">Hasil broadcast, contoh data</caption>
            <tbody>
              {rows.map(([label, n]) => (
                <tr key={label}>
                  <th scope="row" className="w-24 py-2 text-left font-medium">{label}</th>
                  <td className="py-2">
                    <span data-anim="bar" className="block h-2.5 rounded-sm bg-[#3a56d4]" style={{ width: `${(n / 1240) * 100}%` }} />
                  </td>
                  <td data-anim="count" className="w-14 py-2 text-right tabular-nums">{n.toLocaleString("id-ID")}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className={cn("mt-3 border-t pt-3 text-[13px] leading-5", line, soft)}>38 kontak dilewati karena sudah berhenti berlangganan.</p>
        </div>
        <div className={cn("flex flex-col justify-center border-t bg-[#eaeef6] p-5 sm:border-l sm:border-t-0", line)}>
          <div className={cn("overflow-hidden rounded-xl border bg-[#fbfcfe] text-[13px] leading-5", line)}>
            <p className="p-3">Halo Kak Hendra, tas kanvas diskon 15% sampai Minggu. Balas STOP untuk berhenti.</p>
            <p className={cn("border-t py-2 text-center font-medium text-[#3a56d4]", line)}>Lihat katalog</p>
          </div>
          <p className={cn("mt-2.5 text-center text-xs", soft)}>Template disetujui Meta</p>
        </div>
      </div>
    </Panel>
  );
}

/* ---- Dashboard ---- */

const DAYS = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"];
// Messages per 2 hours, starting 00.00. Example data: quiet mornings, busy evenings.
const BUSY = [
  [2, 1, 0, 3, 9, 12, 14, 10, 11, 18, 26, 15],
  [1, 0, 0, 4, 10, 13, 15, 11, 12, 19, 24, 13],
  [2, 1, 0, 3, 8, 14, 13, 12, 10, 17, 27, 16],
  [3, 1, 1, 4, 11, 12, 16, 10, 13, 20, 28, 17],
  [4, 2, 0, 3, 10, 15, 14, 13, 14, 22, 31, 21],
  [6, 3, 1, 5, 13, 18, 20, 17, 19, 27, 34, 26],
  [7, 3, 1, 4, 12, 19, 21, 18, 20, 25, 30, 19],
];

function BusyHours() {
  return (
    <div className="grid grid-cols-[28px_repeat(12,minmax(0,1fr))] gap-1 text-[11px] tabular-nums" role="img" aria-label="Contoh peta jam sibuk. Chat paling ramai antara pukul 18.00 dan 24.00.">
      {DAYS.map((d, r) => (
        <div key={d} className="contents">
          <span className={cn("self-center", soft)}>{d}</span>
          {BUSY[r].map((n, c) => (
            <span key={c} data-anim="cell" className="h-6 rounded-[3px] bg-[#3a56d4]" style={{ opacity: 0.07 + (n / 34) * 0.93 }} />
          ))}
        </div>
      ))}
      <span />
      {BUSY[0].map((_, c) => (
        <span key={c} className={cn("text-center", soft, c % 2 === 1 && "invisible sm:visible")}>{String(c * 2).padStart(2, "0")}</span>
      ))}
    </div>
  );
}

const TREND = { masuk: [412, 438, 401, 476, 521, 640, 594], otomatis: [291, 318, 280, 341, 372, 468, 431] };
const path = (v: number[]) => v.map((n, i) => `${i ? "L" : "M"}${(i * 560) / 6} ${170 - ((n - 200) / 500) * 160}`).join("");

export function DashboardScreen() {
  const stats = [
    ["Pesan masuk", "3.482", "12% lebih banyak dari pekan lalu"],
    ["Dibalas otomatis", "72%", "2.501 oleh bot, 981 oleh tim"],
    ["Waktu balas pertama", "38 detik", "Tim saja: 6 menit"],
    ["Menunggu dibalas", "6", "Tertua sejak 08.52"],
  ];
  return (
    <div className="flex flex-col gap-4 bg-[#eaeef6] p-4 sm:p-5">
      <div className="flex items-baseline justify-between gap-4">
        <span className="font-semibold">Dashboard</span>
        <span className={cn("text-xs", soft)}>7 hari terakhir, contoh data</span>
      </div>
      <dl className={cn("grid grid-cols-2 gap-px overflow-hidden rounded-xl border bg-[#d8dfec] xl:grid-cols-4", line)}>
        {stats.map(([k, v, n]) => (
          <div key={k} className="bg-[#fbfcfe] p-4">
            <dt className={cn("text-[13px]", soft)}>{k}</dt>
            <dd data-anim="count" className="mt-1 text-2xl font-semibold tabular-nums">{v}</dd>
            <dd className={cn("mt-1 text-xs leading-4", soft)}>{n}</dd>
          </div>
        ))}
      </dl>
      <div className="grid gap-4 xl:grid-cols-[1.15fr_1fr]">
        <div className={cn("rounded-xl border bg-[#fbfcfe] p-4", line)}>
          <div className="flex flex-wrap items-center justify-between gap-2 text-[13px]">
            <span className="font-semibold">Tren pesan</span>
            <span className={cn("flex gap-4 text-xs", soft)}>
              <span className="flex items-center gap-1.5"><span className="h-0.5 w-4 bg-[#aab4d4]" />Masuk</span>
              <span className="flex items-center gap-1.5"><span className="h-0.5 w-4 bg-[#3a56d4]" />Dibalas otomatis</span>
            </span>
          </div>
          <svg viewBox="-4 0 568 180" className="mt-3 w-full" role="img" aria-label="Contoh grafik pesan masuk dan pesan yang dibalas otomatis selama 7 hari">
            {[10, 63, 116, 170].map((y) => <path key={y} d={`M0 ${y}H560`} stroke="#d8dfec" />)}
            <path data-anim="line" pathLength={1} d={path(TREND.masuk)} fill="none" stroke="#aab4d4" strokeWidth="2.5" strokeLinejoin="round" />
            <path data-anim="line" pathLength={1} d={path(TREND.otomatis)} fill="none" stroke="#3a56d4" strokeWidth="3" strokeLinejoin="round" />
          </svg>
          <div className={cn("flex justify-between text-[11px]", soft)}>{DAYS.map((d) => <span key={d}>{d}</span>)}</div>
        </div>
        <div className={cn("rounded-xl border bg-[#fbfcfe] p-4", line)}>
          <p className="mb-3 text-[13px] font-semibold">Jam tersibuk (WIB)</p>
          <BusyHours />
        </div>
      </div>
    </div>
  );
}

export function TeamPanel() {
  const rows = [
    ["Dina", 214, 58, "4 menit", 3],
    ["Arif", 187, 49, "7 menit", 2],
    ["Sari", 96, 31, "9 menit", 1],
  ];
  return (
    <Panel title="Kinerja agen" note="7 hari terakhir, contoh data">
      <table className="w-full text-[13px]">
        <thead>
          <tr className={cn("border-b text-left", line, soft)}>
            {["Agen", "Pesan", "Chat", "Waktu balas", "Ditangani"].map((h, i) => (
              <th key={h} scope="col" className={cn("px-3 py-3 font-medium first:pl-5 last:pr-5", i && "text-right", i === 2 && "hidden sm:table-cell")}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r[0]} className={cn("border-b last:border-0", line)}>
              {r.map((v, i) => (
                <td key={i} className={cn("px-3 py-3 tabular-nums first:pl-5 last:pr-5", i ? "text-right" : "font-medium", i === 2 && "hidden sm:table-cell")}>{v}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </Panel>
  );
}

export function Yes({ on }: { on: boolean }) {
  return on ? <Check className="inline size-[18px] text-[#3a56d4]" strokeWidth={2.25} aria-label="Ya" /> : <span className={soft}>Tidak</span>;
}

