"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CalendarClock, Check, ImagePlus, Loader2, Plug, Plus, RefreshCw, Save, Send, Sparkles, Trash2, X, Zap } from "lucide-react";
import { ActionLink } from "@/components/app/action-link";
import { ChannelBadge } from "@/components/app/channel-icon";
import { DatePicker } from "@/components/app/date-picker";
import { SectionCard } from "@/components/app/section-card";
import { SimpleSelect } from "@/components/app/simple-select";
import { useT } from "@/components/i18n-provider";
import { Button } from "@/components/ui/button";
import { gooeyToast } from "@/components/ui/goey-toaster";
import { Input } from "@/components/ui/input";
import { Label, Req } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { errorMessage } from "@/lib/action-error";
import { formatWib, isoToWibInput, wibInputToIso } from "@/lib/broadcast-flow";
import type { ChannelType } from "@/lib/format";
import { savePost, writePost } from "@/lib/post-actions";
import {
  MAX_CAPTION,
  MAX_IMAGES,
  MAX_OLDER,
  MAX_SLIDES,
  POSTER_COLORS,
  POST_TEMPLATES,
  aiPictures,
  fullCaption,
  nextSlot,
  parseHashtags,
  withSlide,
  type AiDraft,
  type PostInput,
  type PostSlide,
  type PosterDesign,
  type PostTemplate,
} from "@/lib/posting";
import { cn } from "@/lib/utils";
import { PostPreview, type Brand } from "./post-preview";
import { CopyCaption, DownloadPictures } from "./post-tools";

export type PostAccount = { id: string; name: string; type: ChannelType; connected: boolean };

const EXAMPLES = [
  "Buatkan postingan lowongan kerja untuk admin toko di Bandung, minimal SMA, lamaran lewat WhatsApp",
  "Promo diskon 20% semua produk sampai akhir minggu ini",
  "Pengumuman toko tutup saat libur dan buka lagi hari Senin",
];

const emptyDesign = (color: string): PosterDesign => ({
  mode: "ai", image: "", older: [], template: "info", badge: "", headline: "", subtitle: "", points: [], footer: "", color, background: "", photo: "", logo: true, idea: "",
});

function Field({ label, htmlFor, count, max, required, children }: { label: string; htmlFor: string; count?: number; max?: number; required?: boolean; children: React.ReactNode }) {
  const t = useT();
  return (
    <div className="space-y-1.5">
      <div className="flex min-h-5 items-center justify-between gap-2">
        <Label htmlFor={htmlFor}><span>{t(label)} {required && <Req />}</span></Label>
        {max !== undefined && <span className={cn("text-[11px] tabular-nums text-muted-foreground", (count ?? 0) > max && "font-medium text-red-600 dark:text-red-400")}>{count}/{max}</span>}
      </div>
      {children}
    </div>
  );
}

const cleanPoints = <T extends { points: string[] }>(s: T): T => ({ ...s, points: s.points.map((p) => p.trim()).filter(Boolean) });
const cleaned = (d: PosterDesign): PosterDesign => ({ ...cleanPoints(d), slides: d.slides?.map(cleanPoints) });
const pictures = (...urls: (string | undefined)[]) => urls.filter((u) => !!u).slice(0, MAX_OLDER) as string[];
const blankSlide: PostSlide = { headline: "", subtitle: "", points: [], footer: "", idea: "", image: "", older: [] };

async function send(url: string, body: BodyInit, json = false): Promise<string> {
  const res = await fetch(url, { method: "POST", body, ...(json && { headers: { "Content-Type": "application/json" } }) });
  const out = (await res.json().catch(() => null)) as { url?: string; error?: string } | null;
  if (!out?.url) throw new Error(out?.error ?? "Gagal mengunggah");
  return out.url;
}

export function PostEditor({
  initial,
  scheduled,
  accounts,
  products,
  brand,
  color,
  canPublish,
  pictureTokens,
  children,
}: {
  initial: PostInput | null; // null = new post
  scheduled: boolean;
  accounts: PostAccount[];
  products: { name: string; photo: string }[];
  brand: Brand;
  color: string;
  canPublish: boolean; // false = everything about accounts and schedules is hidden
  pictureTokens: { first: number; next: number; logo: number }; // cost of one AI picture
  children?: React.ReactNode; // shown under the request until the post is started
}) {
  const t = useT();
  const router = useRouter();
  const postId = useRef(initial?.id ?? null); // a ref: a carousel is saved after each slide
  const [started, setStarted] = useState(!!initial);
  const [prompt, setPrompt] = useState(initial?.prompt ?? "");
  const [missing, setMissing] = useState<string[]>([]);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [caption, setCaption] = useState(initial?.caption ?? "");
  const [tagText, setTagText] = useState(initial?.hashtags.join(" ") ?? "");
  const [design, setDesign] = useState<PosterDesign>(initial?.design ?? emptyDesign(color));
  const [poster, setPoster] = useState(initial ? !!initial.design : true);
  const [photos, setPhotos] = useState<string[]>(initial?.photos ?? []);
  const usable = accounts.filter((a) => a.connected);
  const [channelIds, setChannelIds] = useState<string[]>(initial?.channelIds ?? usable.map((a) => a.id));
  const [scheduledAt, setScheduledAt] = useState<string | null>(initial?.scheduledAt ?? null);
  const [later, setLater] = useState(scheduled);
  const [writing, setWriting] = useState<"all" | "caption" | null>(null);
  const [drawing, setDrawing] = useState(0); // number of the slide being drawn, 0 = none
  const [slideCount, setSlideCount] = useState(1 + (initial?.design?.slides?.length ?? 0)); // how many to ask the AI for
  const [slideAt, setSlideAt] = useState(0); // the slide being edited
  const [uploading, setUploading] = useState(false);
  const [keeping, setKeeping] = useState(false);
  const [mode, setMode] = useState<"draft" | "schedule" | "now" | null>(null);
  const [saving, startSave] = useTransition();
  const photoInput = useRef<HTMLInputElement>(null);
  const backgroundInput = useRef<HTMLInputElement>(null);

  const hashtags = parseHashtags(tagText);
  const set = (patch: Partial<PosterDesign>) => setDesign((d) => ({ ...d, ...patch }));
  const busy = !!writing || !!drawing || uploading || keeping || saving;
  const ai = design.mode === "ai";
  const slides = (ai && design.slides) || [];
  const at = Math.min(slideAt, slides.length);
  const cur: PostSlide = at ? slides[at - 1] : design;
  const setCur = (patch: Partial<PostSlide>) => setDesign((d) => withSlide(d, at, patch));
  const room = MAX_IMAGES - photos.length - (poster ? 1 + slides.length : 0);
  const count = Math.min(slideCount, MAX_IMAGES - photos.length);
  const tokens = pictureTokens.first + (count - 1) * pictureTokens.next + (design.logo && brand.logoUrl ? count * pictureTokens.logo : 0);
  const [day = "", time = ""] = isoToWibInput(scheduledAt).split("T");

  /** Save what the AI made as a draft, so it is in the history even if the page is closed. */
  async function keep(post: Pick<PostInput, "prompt" | "caption" | "hashtags">, d: PosterDesign) {
    // Saving a draft would cancel a schedule, and a template needs its title.
    if (scheduled || (poster && d.mode !== "ai" && !d.headline)) return;
    setKeeping(true);
    try {
      const { id } = await savePost({ id: postId.current, ...post, design: poster ? cleaned(d) : null, photos, channelIds, scheduledAt }, "draft");
      postId.current = id;
    } catch (e) {
      gooeyToast.error(t(errorMessage(e) ?? "Gagal menyimpan"));
    } finally {
      setKeeping(false);
    }
  }

  /** Draws picture `n` (0 = the first). Returns the design with it, or undefined when it failed. */
  async function draw(d: PosterDesign, request: string, n = 0): Promise<PosterDesign | undefined> {
    const whole = d.mode === "ai";
    const s: PostSlide = n ? d.slides![n - 1] : d;
    if (`${s.idea}${whole ? request + s.headline : ""}`.trim().length < 3) return void gooeyToast.error(t("Tulis dulu gambar apa yang mau dibuat"));
    setDrawing(n + 1);
    try {
      const { headline, subtitle, points, footer } = cleanPoints(s);
      const poster = whole
        ? {
            prompt: request, badge: n ? "" : d.badge, headline, subtitle, points, footer, color: d.color, logo: d.logo,
            // Later slides follow the first picture, which already shows the product.
            photo: n && d.image ? "" : d.photo, style: n ? d.image : "", slide: n + 1, slides: 1 + (d.slides?.length ?? 0),
          }
        : undefined;
      const url = await send("/api/posts/image", JSON.stringify({ idea: s.idea, poster }), true);
      if (!whole) {
        set({ background: url });
        return { ...d, background: url };
      }
      const made = { image: url, older: pictures(s.image, ...(s.older ?? [])) };
      setDesign((now) => withSlide(now, n, made));
      return withSlide(d, n, made);
    } catch (e) {
      gooeyToast.error(t(errorMessage(e) ?? "Gambar gagal dibuat"));
    } finally {
      setDrawing(0);
    }
  }

  async function redraw() {
    const done = await draw(design, prompt, at);
    if (done) await keep({ prompt, caption, hashtags }, done);
  }

  async function write(what: "all" | "caption") {
    // Answers to the AI's questions become part of the request, so they are saved with it.
    const extra = missing.filter((q) => answers[q]?.trim()).map((q) => `${q} ${answers[q].trim()}`);
    const request = [prompt.trim(), ...extra].join("\n").slice(0, 2000);
    if (request.length < 3) return gooeyToast.error(t("Tulis dulu postingan apa yang mau dibuat"));
    setWriting(what);
    let draft: AiDraft | undefined;
    try {
      const res = await writePost(request, what === "all" && poster && ai ? count : 1);
      if (!res.draft) return void gooeyToast.error(t(res.error ?? "AI gagal menulis. Coba lagi."));
      draft = res.draft;
    } catch (e) {
      return void gooeyToast.error(t(errorMessage(e) ?? "AI gagal menulis. Coba lagi."));
    } finally {
      setWriting(null);
    }
    setPrompt(request);
    setAnswers({});
    setMissing(draft.missing);
    setCaption(draft.caption);
    setTagText(draft.hashtags.join(" "));
    setStarted(true);
    if (what === "caption") return;
    const { template, badge, headline, subtitle, points, footer } = draft;
    const next: PosterDesign = { ...design, template, badge, headline, subtitle, points, footer, idea: draft.background };
    if (poster && ai) {
      // Paid pictures are kept: a replaced slide's under that slide, a dropped slide's under the first.
      next.slides = draft.slides.map(({ background, ...x }, i) => ({ ...x, idea: background, image: "", older: pictures(slides[i]?.image, ...(slides[i]?.older ?? [])) }));
      next.older = pictures(...(design.older ?? []), ...slides.slice(draft.slides.length).flatMap((x) => [x.image, ...(x.older ?? [])]));
      setSlideAt(0);
    }
    setDesign(next);
    if (!scheduledAt) setScheduledAt(nextSlot(draft.time));
    const saved = { prompt: request, caption: draft.caption, hashtags: draft.hashtags };
    // The AI picture holds the text, so new text needs a new picture. A template background
    // that is already there stays; it costs tokens to draw another.
    if (!poster || (!ai && (design.background || !draft.background))) return void (await keep(saved, next));
    // One by one: each is saved and charged before the next starts, and a failure stops the rest.
    let done = next;
    for (let n = 0; n <= (ai ? draft.slides.length : 0); n++) {
      const made = await draw(done, request, n);
      if (made) done = made;
      await keep(saved, done);
      if (!made) break;
    }
  }

  async function upload(files: FileList | null, onDone: (urls: string[]) => void, limit: number, background = false) {
    if (!files?.length) return;
    setUploading(true);
    const done: string[] = [];
    try {
      for (const file of Array.from(files).slice(0, limit)) {
        const body = new FormData();
        body.append("file", file);
        if (background) body.append("background", "1");
        done.push(await send("/api/posts/upload", body));
      }
    } catch (e) {
      gooeyToast.error(t(errorMessage(e) ?? "Gagal mengunggah"));
    } finally {
      if (done.length) onDone(done);
      setUploading(false);
    }
  }

  function save(how: "draft" | "schedule" | "now") {
    setMode(how);
    startSave(async () => {
      try {
        const { id } = await savePost(
          {
            id: postId.current,
            prompt,
            caption,
            hashtags,
            design: poster ? cleaned(design) : null,
            photos,
            channelIds,
            scheduledAt,
          },
          how,
        );
        gooeyToast.success(t({ draft: canPublish ? "Draft disimpan" : "Postingan disimpan", schedule: "Postingan dijadwalkan", now: "Postingan sedang dikirim" }[how]));
        router.push(how === "draft" ? `/posts/${id}` : "/posts");
        router.refresh();
      } catch (e) {
        gooeyToast.error(t(errorMessage(e) ?? "Gagal menyimpan"));
      }
    });
  }

  // Parts of the poster form that the AI picture and the template share.
  const badgeField = (
    <Field label="Label" htmlFor="poster-badge" count={design.badge.length} max={30}>
      <Input id="poster-badge" value={design.badge} maxLength={30} placeholder={t("mis. LOWONGAN KERJA")} onChange={(e) => set({ badge: e.target.value })} />
    </Field>
  );
  const textFields = (
    <>
      <Field required={!ai} label="Judul poster" htmlFor="poster-headline" count={cur.headline.length} max={60}>
        <Input id="poster-headline" value={cur.headline} maxLength={60} placeholder={t("mis. Dicari Admin Toko")} onChange={(e) => setCur({ headline: e.target.value })} />
      </Field>
      <Field label="Subjudul" htmlFor="poster-subtitle" count={cur.subtitle.length} max={90}>
        <Input id="poster-subtitle" value={cur.subtitle} maxLength={90} placeholder={t("Satu kalimat pendek, boleh kosong")} onChange={(e) => setCur({ subtitle: e.target.value })} />
      </Field>
      {(ai || design.template !== "greeting") && (
        <Field label="Poin (satu per baris, maksimal 5)" htmlFor="poster-points">
          <Textarea id="poster-points" value={cur.points.join("\n")} placeholder={t("mis. Minimal SMA sederajat")} onChange={(e) => setCur({ points: e.target.value.split("\n").slice(0, 5).map((p) => p.slice(0, 70)) })} />
        </Field>
      )}
      <Field label="Ajakan / kontak" htmlFor="poster-footer" count={cur.footer.length} max={90}>
        <Input id="poster-footer" value={cur.footer} maxLength={90} placeholder={t("mis. Kirim lamaran ke WhatsApp 0812…")} onChange={(e) => setCur({ footer: e.target.value })} />
      </Field>
    </>
  );
  const productField = (
    <Field label="Foto produk" htmlFor="poster-product">
      <SimpleSelect
        id="poster-product"
        value={design.photo || "none"}
        onChange={(v) => set({ photo: v === "none" ? "" : v })}
        options={[{ value: "none", label: t("Tanpa foto produk") }, ...products.map((p) => ({ value: p.photo, label: p.name }))]}
      />
    </Field>
  );
  const brandRow = (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex flex-wrap items-center gap-2" role="group" aria-label={t("Warna poster")}>
        {[...new Set([color, ...POSTER_COLORS])].map((c) => (
          <button
            key={c}
            type="button"
            aria-label={t("Warna {c}", { c })}
            aria-pressed={design.color === c}
            onClick={() => set({ color: c })}
            style={{ backgroundColor: c }}
            className="grid size-8 place-items-center rounded-full outline-none ring-offset-2 ring-offset-card focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            {design.color === c && <Check className="size-4 text-white drop-shadow" />}
          </button>
        ))}
      </div>
      <label className="flex items-center gap-2 text-sm">
        <Switch checked={design.logo} onCheckedChange={(logo) => set({ logo })} /> {t("Logo & nama usaha")}
      </label>
    </div>
  );

  const askAi = (
    <SectionCard title="Buat dengan AI" description={canPublish ? "Tulis permintaan Anda. AI menyiapkan gambar, caption, hashtag, dan saran jam posting. Semua bisa diubah." : "Tulis permintaan Anda. AI menyiapkan gambar, caption, dan hashtag. Semua bisa diubah."}>
      <div className="space-y-3">
        <Label htmlFor="post-prompt" className="sr-only">{t("Permintaan")}</Label>
        <Textarea id="post-prompt" value={prompt} maxLength={2000} onChange={(e) => setPrompt(e.target.value)} placeholder={t("Contoh: buatkan saya postingan untuk pelamar kerja, posisi kasir, lokasi Surabaya")} className="min-h-24" />
        {!started && (
          <div className="flex flex-wrap gap-2">
            {EXAMPLES.map((x) => (
              <button key={x} type="button" onClick={() => setPrompt(t(x))} className="rounded-full border border-border px-3 py-1.5 text-left text-xs text-muted-foreground transition-colors hover:border-brand-blue hover:text-foreground">
                {t(x)}
              </button>
            ))}
          </div>
        )}
        {missing.length > 0 && (
          <div className="space-y-3 rounded-[16px] bg-amber-50 p-4 dark:bg-amber-500/10">
            <p className="text-sm font-medium">{t("Info ini belum ada, jadi tidak ditulis di postingan:")}</p>
            {missing.map((q, i) => (
              <div key={q} className="space-y-1">
                <Label htmlFor={`missing-${i}`} className="text-xs font-normal">{q}</Label>
                <Input id={`missing-${i}`} value={answers[q] ?? ""} maxLength={200} placeholder={t("Isi bila perlu")} onChange={(e) => setAnswers({ ...answers, [q]: e.target.value })} className="h-10 bg-card" />
              </div>
            ))}
          </div>
        )}
        {poster && ai && (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <span id="slide-count" className="text-sm font-medium">{t("Jumlah gambar")}</span>
            <div role="radiogroup" aria-labelledby="slide-count" className="flex gap-1.5">
              {Array.from({ length: MAX_SLIDES }, (_, i) => i + 1).map((n) => (
                <button
                  key={n}
                  type="button"
                  role="radio"
                  aria-checked={count === n}
                  disabled={busy || n > MAX_IMAGES - photos.length}
                  onClick={() => setSlideCount(n)}
                  className={cn(
                    "size-9 rounded-full border text-sm font-medium tabular-nums outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50",
                    count === n ? "border-brand-blue bg-blue-50 text-brand-blue dark:bg-blue-500/10 dark:text-blue-300" : "border-border text-muted-foreground hover:text-foreground",
                  )}
                >
                  {n}
                </button>
              ))}
            </div>
            <span className="text-xs text-muted-foreground">
              {t(count > 1 ? "Carousel {n} gambar, sekitar {tokens} token" : "{n} gambar, sekitar {tokens} token", { n: count, tokens: tokens.toLocaleString("id-ID") })}
            </span>
          </div>
        )}
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" onClick={() => write("all")} disabled={busy || prompt.trim().length < 3}>
            {writing === "all" ? <Loader2 className="size-4 animate-spin" /> : <Sparkles className="size-4" />}
            {t(writing === "all" ? "AI sedang menulis…" : !started ? "Buat postingan" : missing.length ? "Lengkapi dengan AI" : poster && ai ? "Buat ulang teks & gambar" : "Buat ulang teks")}
          </Button>
          {!started && (
            <Button type="button" variant="ghost" onClick={() => { set({ mode: "template" }); setStarted(true); }} disabled={busy}>
              {t("Isi sendiri tanpa AI")}
            </Button>
          )}
        </div>
      </div>
    </SectionCard>
  );
  // The account chosen for each network, else any connected one, else the shop's name.
  const nameOf = (type: ChannelType) => (accounts.find((a) => a.type === type && channelIds.includes(a.id)) ?? accounts.find((a) => a.type === type))?.name;
  const made = poster && ai ? aiPictures(design) : [];
  const drawingText = drawing && slides.length ? t("Menggambar slide {n} dari {total}…", { n: drawing, total: slides.length + 1 }) : t("Menggambar, bisa sampai 2 menit…");
  const preview = (
    <PostPreview
      design={started && poster && !ai ? design : null}
      photos={[...made, ...photos]}
      caption={caption}
      hashtags={hashtags}
      brand={brand}
      names={{ facebook: nameOf("facebook"), instagram: nameOf("instagram") }}
      busy={writing === "all" ? "AI sedang menulis…" : drawing ? (ai ? drawingText : "Menggambar latar…") : undefined}
    />
  );
  // Same outer layout as below, so the preview keeps the chosen tab when the draft arrives.
  if (!started) {
    return (
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="min-w-0 space-y-4">
          {askAi}
          {children}
        </div>
        <div className="space-y-3 lg:sticky lg:top-4">{preview}</div>
      </div>
    );
  }

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
      <div className="min-w-0 space-y-4">
        {askAi}

        <SectionCard
          title="Gambar postingan"
          description={ai ? "AI membuat gambar jadi, lengkap dengan tulisannya. Cek ejaannya sebelum diposting." : "Tulisan dan logo ditempel sistem, jadi ejaannya selalu sama dengan yang Anda isi."}
          action={<Switch checked={poster} onCheckedChange={setPoster} aria-label={t("Pakai gambar")} />}
        >
          {poster ? (
            <div className="space-y-4">
              <Tabs value={ai ? "ai" : "template"} onValueChange={(v) => set({ mode: v as PosterDesign["mode"] })}>
                <TabsList aria-label={t("Cara membuat gambar")}>
                  <TabsTrigger value="ai" disabled={busy}><Sparkles className="size-3.5" /> {t("Gambar AI")}</TabsTrigger>
                  <TabsTrigger value="template" disabled={busy}>{t("Template")}</TabsTrigger>
                </TabsList>
              </Tabs>
              {ai ? (
                <>
                  <div className="flex flex-wrap gap-2" role="group" aria-label={t("Slide")}>
                    {[design, ...slides].map((x, i) => (
                      <button
                        key={i}
                        type="button"
                        aria-pressed={i === at}
                        aria-label={t(x.image ? "Slide {n}" : "Slide {n}, belum digambar", { n: i + 1 })}
                        onClick={() => setSlideAt(i)}
                        className={cn(
                          "relative grid aspect-[4/5] w-16 place-items-center overflow-hidden rounded-xl border-2 bg-muted text-muted-foreground outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50",
                          i === at ? "border-brand-blue" : "border-transparent hover:border-border",
                        )}
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element -- tenant upload */}
                        {x.image ? <img src={x.image} alt="" className="size-full object-cover" /> : drawing === i + 1 ? <Loader2 className="size-4 animate-spin" /> : <ImagePlus className="size-4" />}
                        <span className="absolute left-1 top-1 grid size-4.5 place-items-center rounded-full bg-black/60 text-[10px] font-semibold tabular-nums text-white">{i + 1}</span>
                      </button>
                    ))}
                    {1 + slides.length < MAX_SLIDES && room > 0 && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          set({ slides: [...slides, blankSlide] });
                          setSlideAt(slides.length + 1);
                          setSlideCount(slides.length + 2);
                        }}
                        className="flex aspect-[4/5] w-16 flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-border text-[11px] text-muted-foreground outline-none transition-colors hover:border-brand-blue hover:text-brand-blue focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50"
                      >
                        <Plus className="size-4" /> {t("Slide")}
                      </button>
                    )}
                  </div>
                  <Field required label="Isi gambar" htmlFor="poster-idea" count={cur.idea.length} max={400}>
                    <Textarea id="poster-idea" value={cur.idea} maxLength={400} placeholder={t("mis. pemuda berkemeja putih tersenyum sambil memegang map lamaran di kantor yang terang")} onChange={(e) => setCur({ idea: e.target.value })} />
                  </Field>
                  {at === 0 && products.length > 0 && productField}
                  {brandRow}
                  <details className="rounded-[16px] border border-border px-4 py-3">
                    <summary className="cursor-pointer text-sm font-medium">{t("Ubah tulisan di gambar")}</summary>
                    <div className="space-y-4 pt-4">
                      {at === 0 && badgeField}
                      {textFields}
                    </div>
                  </details>
                  <div className="space-y-2">
                    <div className="flex flex-wrap gap-2">
                      <Button type="button" variant="outline" disabled={busy} onClick={redraw}>
                        {drawing ? <Loader2 className="size-4 animate-spin" /> : <Sparkles className="size-4" />}
                        {drawing ? drawingText : slides.length ? t(cur.image ? "Buat ulang slide {n}" : "Buat slide {n}", { n: at + 1 }) : t(cur.image ? "Buat ulang gambar" : "Buat gambar")}
                      </Button>
                      {at > 0 && (
                        <Button
                          type="button"
                          variant="ghost"
                          disabled={busy}
                          onClick={() => {
                            set({ slides: slides.filter((_, i) => i !== at - 1) });
                            setSlideAt(at - 1);
                            setSlideCount(slides.length);
                          }}
                        >
                          <Trash2 className="size-4" /> {t("Hapus slide")}
                        </Button>
                      )}
                    </div>
                    {!!cur.older?.length && (
                      <div className="space-y-1.5 pt-1">
                        <p className="text-sm font-medium">{t("Gambar sebelumnya")}</p>
                        <div className="flex flex-wrap gap-2">
                          {cur.older.map((url, i) => (
                            <button
                              key={url}
                              type="button"
                              disabled={busy}
                              aria-label={t("Pakai gambar sebelumnya {n}", { n: i + 1 })}
                              onClick={() => setCur({ image: url, older: pictures(cur.image, ...cur.older!.filter((u) => u !== url)) })}
                              className="w-16 overflow-hidden rounded-lg border border-border outline-none transition-colors hover:border-brand-blue focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50"
                            >
                              {/* eslint-disable-next-line @next/next/no-img-element -- tenant upload */}
                              <img src={url} alt="" loading="lazy" className="aspect-[4/5] w-full object-cover" />
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                    <p className="text-xs text-muted-foreground">{t("Perubahan di sini baru terlihat setelah gambar dibuat ulang. Satu gambar AI memakai token jauh lebih banyak daripada teks.")}</p>
                  </div>
                </>
              ) : (
                <>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field label="Template" htmlFor="poster-template">
                      <SimpleSelect id="poster-template" value={design.template} onChange={(v) => v && set({ template: v as PostTemplate })} options={POST_TEMPLATES.map((x) => ({ value: x.value, label: t(x.label) }))} />
                    </Field>
                    {badgeField}
                  </div>
                  {textFields}
                  {design.template === "product" && productField}
                  {brandRow}
                  <Field label="Latar gambar" htmlFor="poster-idea">
                    <Textarea id="poster-idea" value={design.idea} maxLength={400} placeholder={t("mis. suasana toko yang rapi dan terang")} onChange={(e) => set({ idea: e.target.value })} />
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <Button type="button" variant="outline" size="sm" disabled={busy} onClick={redraw}>
                        {drawing ? <Loader2 className="size-3.5 animate-spin" /> : <Sparkles className="size-3.5" />}
                        {t(drawing ? "Menggambar, bisa sampai 2 menit…" : design.background ? "Buat ulang latar" : "Buat latar AI")}
                      </Button>
                      <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => backgroundInput.current?.click()}>
                        <ImagePlus className="size-3.5" /> {t("Unggah latar")}
                      </Button>
                      {design.background && (
                        <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={() => set({ background: "" })}>
                          <X className="size-3.5" /> {t("Hapus latar")}
                        </Button>
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground">{t("Satu gambar AI memakai token jauh lebih banyak daripada teks.")}</p>
                    <input ref={backgroundInput} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => { void upload(e.target.files, ([url]) => set({ background: url }), 1, true); e.target.value = ""; }} />
                  </Field>
                </>
              )}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">{t("Tanpa gambar buatan. Postingan berisi caption dan foto Anda sendiri.")}</p>
          )}
        </SectionCard>

        <SectionCard
          title="Caption"
          action={
            prompt.trim().length >= 3 && (
              <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => write("caption")}>
                {writing === "caption" ? <Loader2 className="size-3.5 animate-spin" /> : <RefreshCw className="size-3.5" />} {t("Buat ulang caption")}
              </Button>
            )
          }
        >
          <div className="space-y-4">
            <Field label="Isi caption" htmlFor="post-caption" count={fullCaption(caption, hashtags).length} max={MAX_CAPTION}>
              <Textarea id="post-caption" value={caption} placeholder={t("Tulis caption postingan")} onChange={(e) => setCaption(e.target.value)} className="min-h-40" />
            </Field>
            <Field label="Hashtag (maksimal 5)" htmlFor="post-tags">
              <Input id="post-tags" value={tagText} placeholder="#lowongankerja #bandung" onChange={(e) => setTagText(e.target.value)} onBlur={() => setTagText(hashtags.join(" "))} />
            </Field>
          </div>
        </SectionCard>

        <SectionCard title="Foto tambahan" description="Tampil setelah gambar postingan. Maksimal 10 foto, termasuk gambar itu. Foto yang terlalu lebar atau tinggi diberi pinggiran putih.">
          <div className="flex flex-wrap gap-3">
            {photos.map((url) => (
              <div key={url} className="relative size-24 overflow-hidden rounded-xl border border-border">
                {/* eslint-disable-next-line @next/next/no-img-element -- tenant upload */}
                <img src={url} alt="" className="size-full object-cover" />
                <button type="button" aria-label={t("Hapus foto")} onClick={() => setPhotos(photos.filter((p) => p !== url))} className="absolute right-1 top-1 grid size-6 place-items-center rounded-full bg-black/60 text-white hover:bg-black/80">
                  <Trash2 className="size-3.5" />
                </button>
              </div>
            ))}
            {room > 0 && (
              <button type="button" disabled={busy} onClick={() => photoInput.current?.click()} className="grid size-24 place-items-center rounded-xl border border-dashed border-border text-muted-foreground transition-colors hover:border-brand-blue hover:text-brand-blue disabled:opacity-50">
                <span className="flex flex-col items-center gap-1 text-xs">
                  {uploading ? <Loader2 className="size-5 animate-spin" /> : <ImagePlus className="size-5" />} {t("Tambah foto")}
                </span>
              </button>
            )}
          </div>
          <input ref={photoInput} type="file" multiple accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => { void upload(e.target.files, (urls) => setPhotos((p) => [...p, ...urls]), room); e.target.value = ""; }} />
        </SectionCard>

        {canPublish && (
          <SectionCard title="Akun & jadwal">
            {accounts.length === 0 ? (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm text-muted-foreground">{t("Belum ada akun Facebook atau Instagram yang terhubung.")}</p>
                <ActionLink href="/channels/connect">
                  <Plug className="size-4" /> {t("Hubungkan Channel")}
                </ActionLink>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="flex flex-wrap gap-2" role="group" aria-label={t("Akun tujuan")}>
                  {accounts.map((a) => {
                    const on = channelIds.includes(a.id);
                    return (
                      <button
                        key={a.id}
                        type="button"
                        aria-pressed={on}
                        disabled={!a.connected && !on}
                        onClick={() => setChannelIds(on ? channelIds.filter((x) => x !== a.id) : [...channelIds, a.id])}
                        className={cn(
                          "inline-flex max-w-full items-center gap-2 rounded-full border px-3 py-1.5 text-sm transition-colors disabled:opacity-50",
                          on ? "border-brand-blue bg-blue-50 font-medium text-brand-blue dark:bg-blue-500/10 dark:text-blue-300" : "border-border text-muted-foreground hover:text-foreground",
                        )}
                      >
                        <ChannelBadge type={a.type} size="sm" /> <span className="truncate">{a.name}</span>
                        {a.connected ? on && <Check className="size-3.5 shrink-0" /> : <span className="text-xs">{t("terputus")}</span>}
                      </button>
                    );
                  })}
                </div>
                <div className="grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label={t("Waktu posting")}>
                  {[
                    { on: !later, set: false, icon: Zap, label: "Posting sekarang", desc: "Terbit beberapa detik setelah dikirim" },
                    { on: later, set: true, icon: CalendarClock, label: "Jadwalkan", desc: "Pilih tanggal & jam (WIB)" },
                  ].map((o) => (
                    <button
                      key={o.label}
                      type="button"
                      role="radio"
                      aria-checked={o.on}
                      onClick={() => {
                        setLater(o.set);
                        if (o.set && !scheduledAt) setScheduledAt(nextSlot(""));
                      }}
                      className={cn("flex items-start gap-2.5 rounded-[16px] border px-3.5 py-3 text-left transition-colors", o.on ? "border-brand-blue bg-blue-50 dark:bg-blue-500/10" : "border-border hover:bg-muted/60")}
                    >
                      <o.icon className={cn("mt-0.5 size-4 shrink-0", o.on ? "text-brand-blue" : "text-muted-foreground")} />
                      <span>
                        <span className={cn("block text-sm font-medium", o.on && "text-brand-blue")}>{t(o.label)}</span>
                        <span className="block text-xs text-muted-foreground">{t(o.desc)}</span>
                      </span>
                    </button>
                  ))}
                </div>
                {later && (
                  <div className="space-y-2">
                    <div className="flex max-w-sm gap-2">
                      <DatePicker label={t("Tanggal posting")} value={day} onChange={(v) => setScheduledAt(v ? wibInputToIso(`${v}T${time || "19:00"}`) : null)} className="min-w-0 flex-1" />
                      <Input type="time" aria-label={t("Jam posting")} value={time} disabled={!day} onChange={(e) => e.target.value && setScheduledAt(wibInputToIso(`${day}T${e.target.value}`))} className="w-28 tabular-nums" />
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {scheduledAt && t("Terbit {when}.", { when: formatWib(scheduledAt) })} {t("Saran jam dari AI memakai jam ramai pada umumnya, bukan data akun Anda.")}
                    </p>
                  </div>
                )}
              </div>
            )}
          </SectionCard>
        )}
      </div>

      <div className="space-y-3 lg:sticky lg:top-4">
        {preview}
        {/* A saved post has its download and copy buttons at the top of the page. */}
        {!initial && (made.length > 0 || hashtags.length > 0 || caption.trim()) && (
          <div className="flex flex-wrap gap-2">
            {made.length > 0 && !busy && <DownloadPictures urls={made} />}
            <CopyCaption text={fullCaption(caption, hashtags)} />
          </div>
        )}
        {canPublish && (
          <Button type="button" className="w-full" disabled={busy || channelIds.length === 0} onClick={() => save(later ? "schedule" : "now")}>
            {saving && mode !== "draft" ? <Loader2 className="size-4 animate-spin" /> : later ? <CalendarClock className="size-4" /> : <Send className="size-4" />}
            {t(later ? "Jadwalkan" : "Posting sekarang")}
          </Button>
        )}
        <Button type="button" variant={canPublish ? "outline" : "default"} className="w-full" disabled={busy} onClick={() => save("draft")}>
          {saving && mode === "draft" ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
          {t(scheduled ? "Batalkan jadwal, simpan draft" : canPublish ? "Simpan draft" : "Simpan")}
        </Button>
      </div>
    </div>
  );
}
