"use client";

import { Switch } from "@/components/ui/switch";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { SimpleSelect } from "@/components/app/simple-select";
import { errorMessage } from "@/lib/action-error";
import { useEffect, useRef, useState, useTransition } from "react";
import { useForm, Controller, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { ArrowLeft, ArrowRight, Save, Plus, X, Check } from "lucide-react";
import { gooeyToast } from "@/components/ui/goey-toaster";
import { Card, CardContent, CardFooter } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ActionLink } from "@/components/app/action-link";
import { createPlan, updatePlan, type PlanInput } from "@/lib/billing-actions";
import { cn } from "@/lib/utils";
import { EntitlementList } from "@/components/app/entitlement-list";
import { PlanLimitsFields, PlanMenusFields, PlanSection } from "@/components/app/plan-entitlements-editor";
import { useT } from "@/components/i18n-provider";
import { TIER_DEFAULTS, type PlanEntitlements } from "@/lib/plan-config";
import { PageHeader } from "@/components/app/page-header";

// Format angka ke ribuan id-ID ("12.500"); "" kalau kosong/0 opsional.
function groupID(n: number): string {
  return n.toLocaleString("id-ID");
}
function onlyDigits(s: string): string {
  return s.replace(/\D/g, "");
}

const schema = z.object({
  name: z.string().trim().min(1, "Nama paket wajib diisi").max(120, "Nama maksimal 120 karakter"),
  slug: z
    .string()
    .trim()
    .min(1, "Slug wajib diisi")
    .max(80, "Slug maksimal 80 karakter")
    .regex(/^[a-z0-9-]+$/i, "Slug hanya boleh huruf, angka, dan tanda hubung"),
  tier: z.enum(["basic", "pro", "business", "enterprise"]),
  priceIdr: z.coerce.number().int("Harga harus bilangan bulat").min(0, "Harga tidak boleh negatif"),
  period: z.enum(["month", "year"]),
  quota: z
    .union([z.coerce.number().int("Kuota harus bilangan bulat").min(0, "Kuota tidak boleh negatif"), z.literal("")])
    .optional(),
  description: z.string().trim().max(500, "Deskripsi maksimal 500 karakter").optional().or(z.literal("")),
  features: z.string().optional(),
  isActive: z.boolean(),
  highlight: z.boolean(),
  sortOrder: z.coerce.number().int("Urutan harus bilangan bulat"),
});

type Values = z.input<typeof schema>;

export interface PlanInitial {
  tier: "basic" | "pro" | "business" | "enterprise";
  name: string;
  slug: string;
  priceIdr: number;
  period: "month" | "year";
  quota: number | null;
  description: string;
  features: string[];
  isActive: boolean;
  highlight: boolean;
  sortOrder: number;
  entitlements?: PlanEntitlements;
}

const STEPS = [
  { title: "Info & harga", hint: "Nama, tier, dan harga paket." },
  { title: "Batas", hint: "Jumlah channel, token AI, tim, dan broadcast." },
  { title: "Menu & fitur", hint: "Menu dan langkah flow yang didapat klien." },
  { title: "Tampilan & cek", hint: "Isi kartu harga, lalu periksa sebelum disimpan." },
];
const LAST = STEPS.length - 1;

const inputCls =
  "h-11 w-full text-sm";

export function PlanForm({
  mode,
  planId,
  initial,
}: {
  mode: "create" | "edit";
  planId?: string;
  initial?: PlanInitial;
}) {
  const t = useT();
  const [pending, start] = useTransition();
  const [step, setStep] = useState(0);
  const heading = useRef<HTMLHeadingElement>(null);
  const moved = useRef(false);
  // A new step starts at its title, also for screen readers.
  useEffect(() => {
    if (moved.current) heading.current?.focus();
    moved.current = true;
  }, [step]);
  const [ent, setEnt] = useState<PlanEntitlements>(initial?.entitlements ?? TIER_DEFAULTS[initial?.tier ?? "pro"]);
  const {
    register,
    handleSubmit,
    control,
    trigger,
    formState: { errors },
  } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: initial?.name ?? "",
      slug: initial?.slug ?? "",
      tier: initial?.tier ?? "pro",
      priceIdr: initial?.priceIdr ?? 0,
      period: initial?.period ?? "month",
      quota: initial?.quota == null ? "" : initial.quota,
      description: initial?.description ?? "",
      features: (initial?.features ?? []).join("\n"),
      isActive: initial?.isActive ?? true,
      highlight: initial?.highlight ?? false,
      sortOrder: initial?.sortOrder ?? 0,
    },
  });

  // Every checked field is on the first step, so that one is checked before leaving it.
  async function go(to: number) {
    if (step === 0 && to > 0 && !(await trigger(undefined, { shouldFocus: true }))) return;
    setStep(to);
  }

  function onSubmit(v: Values) {
    const quotaRaw = v.quota;
    const payload: PlanInput = {
      tier: v.tier as PlanInput["tier"],
      name: String(v.name).trim(),
      slug: String(v.slug).trim(),
      priceIdr: Number(v.priceIdr) || 0,
      period: v.period,
      quota: quotaRaw === "" || quotaRaw == null ? null : Number(quotaRaw),
      description: (v.description ?? "").toString(),
      features: (v.features ?? "")
        .toString()
        .split("\n")
        .map((f) => f.trim())
        .filter(Boolean),
      isActive: !!v.isActive,
      highlight: !!v.highlight,
      sortOrder: Number(v.sortOrder) || 0,
      aiTokensMonthly: ent.aiTokensMonthly,
      limits: ent.limits,
      featureFlags: ent.features,
      flowNodes: ent.flowNodes,
    };
    start(async () => {
      try {
        if (mode === "edit" && planId) await updatePlan(planId, payload);
        else await createPlan(payload);
      } catch (err) {
        const msg = errorMessage(err) ?? "Gagal menyimpan paket";
        if (!msg.includes("NEXT_REDIRECT")) gooeyToast.error(msg);
      }
    });
  }

  return (
    <form
      noValidate
      onSubmit={(e) => {
        // Enter in a field of a new plan goes on to the next step; only the last one saves.
        if (mode === "create" && step < LAST) {
          e.preventDefault();
          void go(step + 1);
          return;
        }
        void handleSubmit(onSubmit, () => setStep(0))(e);
      }}
    >
      <PageHeader
        title={mode === "edit" ? "Edit Paket" : "Paket Baru"}
        description={"Paket harga global SaaS untuk seluruh tenant ChatCepat."}
      />
      <Card>
        <ol className="grid grid-cols-4 gap-1 border-b border-border px-3 pb-4 sm:gap-2 sm:px-6" aria-label="Langkah pengisian">
          {STEPS.map((s, i) => (
            <li key={s.title}>
              <button
                type="button"
                aria-current={i === step ? "step" : undefined}
                onClick={() => go(i)}
                className="flex w-full flex-col items-center gap-1.5 rounded-xl px-1 py-2 text-center outline-none transition-colors hover:bg-muted/50 focus-visible:ring-3 focus-visible:ring-ring/50 sm:flex-row sm:gap-3 sm:px-3 sm:text-left"
              >
                <span
                  className={cn(
                    "grid size-8 shrink-0 place-items-center rounded-full text-sm font-semibold tabular-nums",
                    i === step ? "bg-primary text-primary-foreground" : i < step ? "bg-blue-50 text-brand-blue dark:bg-blue-500/10" : "bg-muted text-muted-foreground",
                  )}
                >
                  {i < step ? <Check className="size-4" /> : i + 1}
                </span>
                <span className={cn("text-[11px] font-medium leading-tight sm:text-sm", i === step ? "text-foreground" : "text-muted-foreground")}>{s.title}</span>
              </button>
            </li>
          ))}
        </ol>
        <CardContent className="space-y-6">
          <div>
            <h2 ref={heading} tabIndex={-1} className="scroll-mt-52 text-lg font-semibold outline-none">{STEPS[step].title}</h2>
            <p className="text-sm text-muted-foreground">{STEPS[step].hint}</p>
          </div>

          {step === 0 && (
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="name" className="mb-1.5 block text-sm font-medium text-foreground">
                  Nama Paket
                </label>
                <Input id="name" {...register("name")} placeholder="Business" className={inputCls} />
                {errors.name && <p className="mt-1.5 text-xs font-medium text-danger">{errors.name.message}</p>}
              </div>
              <div>
                <label htmlFor="slug" className="mb-1.5 block text-sm font-medium text-foreground">
                  Slug
                </label>
                <Input id="slug" {...register("slug")} placeholder="business" className={inputCls} />
                {errors.slug && <p className="mt-1.5 text-xs font-medium text-danger">{errors.slug.message}</p>}
                <p className="mt-1.5 text-xs text-muted-foreground">Dipakai di URL & pemilihan paket.</p>
              </div>
              <div>
                <label htmlFor="tier" className="mb-1.5 block text-sm font-medium text-foreground">
                  Tier
                </label>
                <Controller
                  control={control}
                  name="tier"
                  render={({ field }) => (
                    <SimpleSelect
                      id="tier"
                      value={field.value}
                      onChange={field.onChange}
                      options={[
                        { value: "basic", label: "Basic" },
                        { value: "pro", label: "Pro" },
                        { value: "business", label: "Business" },
                        { value: "enterprise", label: "Enterprise" },
                      ]}
                      className={inputCls}
                    />
                  )}
                />
              </div>
              <div>
                <label htmlFor="sortOrder" className="mb-1.5 block text-sm font-medium text-foreground">
                  Urutan Tampil
                </label>
                <Input id="sortOrder" placeholder="0" type="number" {...register("sortOrder")} className={inputCls} />
                {errors.sortOrder && (
                  <p className="mt-1.5 text-xs font-medium text-danger">{errors.sortOrder.message}</p>
                )}
              </div>
              <div>
                <label htmlFor="priceIdr" className="mb-1.5 block text-sm font-medium text-foreground">
                  Harga
                </label>
                <Controller
                  control={control}
                  name="priceIdr"
                  render={({ field }) => {
                    const num = Number(field.value) || 0;
                    return (
                      <div className="relative">
                        <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-sm font-semibold text-muted-foreground">
                          Rp
                        </span>
                        <Input
                          id="priceIdr"
                          inputMode="numeric"
                          autoComplete="off"
                          value={num === 0 ? "" : groupID(num)}
                          onChange={(e) => {
                            const d = onlyDigits(e.target.value);
                            field.onChange(d === "" ? 0 : Number(d));
                          }}
                          placeholder="0"
                          className={cn(inputCls, "pl-11 font-medium tabular-nums")}
                        />
                      </div>
                    );
                  }}
                />
                {errors.priceIdr && (
                  <p className="mt-1.5 text-xs font-medium text-danger">{errors.priceIdr.message}</p>
                )}
                <PricePreview control={control} />
              </div>
              <div>
                <label htmlFor="period" className="mb-1.5 block text-sm font-medium text-foreground">
                  Periode
                </label>
                <Controller
                  control={control}
                  name="period"
                  render={({ field }) => (
                    <SimpleSelect
                      id="period"
                      value={field.value}
                      onChange={field.onChange}
                      options={[
                        { value: "month", label: "Bulanan" },
                        { value: "year", label: "Tahunan" },
                      ]}
                      className={inputCls}
                    />
                  )}
                />
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="description" className="mb-1.5 block text-sm font-medium text-foreground">
                  Deskripsi
                </label>
                <Textarea
                  id="description"
                  {...register("description")}
                  rows={2}
                  placeholder="Cocok untuk bisnis yang sedang bertumbuh."
                  className="w-full py-2.5 text-sm"
                />
                {errors.description && (
                  <p className="mt-1.5 text-xs font-medium text-danger">{errors.description.message}</p>
                )}
              </div>
            </div>
          )}

          {step === 1 && <PlanLimitsFields value={ent} onChange={setEnt} />}
          {step === 2 && <PlanMenusFields value={ent} onChange={setEnt} />}

          {step === LAST && (
            <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
              <div className="space-y-6">
                <PlanSection title="Kartu harga">
                  <div className="space-y-4">
              <div>
                <label htmlFor="quota" className="mb-1.5 block text-sm font-medium text-foreground">
                  Kuota percakapan / bulan
                </label>
                <Controller
                  control={control}
                  name="quota"
                  render={({ field }) => {
                    const raw = field.value;
                    const num = raw === "" || raw == null ? null : Number(raw);
                    return (
                      <Input
                        id="quota"
                        inputMode="numeric"
                        autoComplete="off"
                        value={num == null ? "" : groupID(num)}
                        onChange={(e) => {
                          const d = onlyDigits(e.target.value);
                          field.onChange(d === "" ? "" : Number(d));
                        }}
                        placeholder="mis. 5.000"
                        className={cn(inputCls, "tabular-nums")}
                      />
                    );
                  }}
                />
                {errors.quota && <p className="mt-1.5 text-xs font-medium text-danger">{errors.quota.message}</p>}
                <p className="mt-1.5 text-xs text-muted-foreground">Hanya tulisan di halaman harga, tidak membatasi klien. Kosong = tidak ditulis.</p>
              </div>
              <div>
                <label className="mb-1.5 block text-sm font-medium text-foreground">Poin jualan (tampil di halaman harga)</label>
                <Controller
                  control={control}
                  name="features"
                  render={({ field }) => {
                    const arr = (field.value ?? "")
                      .toString()
                      .split("\n")
                      .map((s) => s.trim())
                      .filter(Boolean);
                    return (
                      <FeatureInput value={arr} onChange={(v) => field.onChange(v.join("\n"))} />
                    );
                  }}
                />
                <p className="mt-1.5 text-xs text-muted-foreground">
                  Ketik fitur lalu tekan Enter. Klik ✕ untuk menghapus.
                </p>
              </div>
                  </div>
                </PlanSection>
                <PlanSection title="Opsi">
                  <div className="flex flex-col gap-4">
              <Controller
                control={control}
                name="isActive"
                render={({ field }) => (
                  <label className="flex items-center gap-2.5 text-sm font-medium text-foreground">
                    <Switch checked={!!field.value} onCheckedChange={field.onChange} />
                    Aktif (tampil di halaman harga)
                  </label>
                )}
              />
              <Controller
                control={control}
                name="highlight"
                render={({ field }) => (
                  <label className="flex items-center gap-2.5 text-sm font-medium text-foreground">
                    <Switch checked={!!field.value} onCheckedChange={field.onChange} />
                    Sorot sebagai paket populer
                  </label>
                )}
              />
                  </div>
                </PlanSection>
              </div>
              <PlanSummary control={control}>
                <EntitlementList e={ent} t={t} />
              </PlanSummary>
            </div>
          )}
        </CardContent>

        <CardFooter className="flex-wrap justify-between gap-2 border-t border-border">
          {step === 0 ? (
            <ActionLink href="/admin/plans" variant="outline" className="px-5">
              Batal
            </ActionLink>
          ) : (
            <Button type="button" variant="outline" size="lg" className="px-5" onClick={() => go(step - 1)}>
              <ArrowLeft className="size-4" /> Kembali
            </Button>
          )}
          <div className="flex flex-wrap gap-2">
            {step < LAST && (
              // A submit button in a new plan, or Enter in a field does nothing.
              <Button
                key="next"
                type={mode === "edit" ? "button" : "submit"}
                variant={mode === "edit" ? "outline" : "default"}
                size="lg"
                className="px-5"
                onClick={mode === "edit" ? () => go(step + 1) : undefined}
              >
                Lanjut <ArrowRight className="size-4" />
              </Button>
            )}
            {(mode === "edit" || step === LAST) && (
              <Button key="save" type="submit" size="lg" disabled={pending} className="px-5">
                <Save className="size-4" /> {pending ? "Menyimpan…" : "Simpan Paket"}
              </Button>
            )}
          </div>
        </CardFooter>
      </Card>
    </form>
  );
}

// The plan as it will be sold, to check before saving.
function PlanSummary({ control, children }: { control: ReturnType<typeof useForm<Values>>["control"]; children: React.ReactNode }) {
  const [name, price, period] = useWatch({ control, name: ["name", "priceIdr", "period"] });
  return (
    <aside aria-label="Ringkasan paket" className="rounded-[16px] bg-muted/50 p-5">
      <p className="text-xs text-muted-foreground">Yang didapat klien</p>
      <p className="mt-1 break-words text-lg font-semibold">{String(name).trim() || "Tanpa nama"}</p>
      <p className="mb-4 text-sm font-medium tabular-nums text-brand-blue">
        {Number(price) > 0 ? `Rp ${groupID(Number(price))} / ${period === "year" ? "tahun" : "bulan"}` : "Harga custom"}
      </p>
      {children}
    </aside>
  );
}

// Input fitur berbasis chip: ketik + Enter tambah, ✕ hapus. Lebih mudah dari textarea.
function FeatureInput({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  const [draft, setDraft] = useState("");

  function add() {
    const t = draft.trim();
    if (!t) return;
    if (!value.includes(t)) onChange([...value, t]);
    setDraft("");
  }
  function remove(i: number) {
    onChange(value.filter((_, idx) => idx !== i));
  }

  return (
    <div className="rounded-[16px] border border-field-border bg-field p-2.5 transition-shadow focus-within:border-brand-blue focus-within:bg-card focus-within:ring-4 focus-within:ring-brand-blue/10">
      {value.length > 0 && (
        <ul className="mb-2 flex flex-wrap gap-2">
          {value.map((f, i) => (
            <li
              key={f}
              className="inline-flex items-center gap-1.5 rounded-full bg-blue-100 py-1 pl-3 pr-1.5 text-sm font-medium text-brand-navy dark:bg-blue-500/15 dark:text-blue-300"
            >
              <Check className="size-3.5 shrink-0 text-brand-blue" />
              {f}
              <button
                type="button"
                onClick={() => remove(i)}
                aria-label={`Hapus ${f}`}
                className="grid size-4 place-items-center rounded-full text-brand-navy/60 transition hover:bg-brand-navy/10 hover:text-brand-navy"
              >
                <X className="size-3" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="flex items-center gap-2">
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              add();
            } else if (e.key === "Backspace" && draft === "" && value.length > 0) {
              remove(value.length - 1);
            }
          }}
          placeholder={value.length === 0 ? "mis. Unlimited agen" : "Tambah fitur…"}
          className="h-8 flex-1 bg-transparent px-1 text-sm outline-none placeholder:text-muted-foreground/70"
        />
        <button
          type="button"
          onClick={add}
          disabled={!draft.trim()}
          className="inline-flex h-8 items-center gap-1 rounded-full bg-brand-blue px-2.5 text-xs font-semibold text-white transition hover:opacity-90 disabled:opacity-40"
        >
          <Plus className="size-3.5" /> Tambah
        </button>
      </div>
    </div>
  );
}

// Preview harga reaktif tanpa watch() (hindari React Compiler skip).
function PricePreview({ control }: { control: ReturnType<typeof useForm<Values>>["control"] }) {
  const price = Number(useWatch({ control, name: "priceIdr" })) || 0;
  const period = useWatch({ control, name: "period" });
  return (
    <p className="mt-1.5 text-xs text-muted-foreground">
      {price > 0
        ? `Rp ${groupID(price)} / ${period === "year" ? "tahun" : "bulan"}`
        : "0 = harga custom (“Hubungi kami”)."}
    </p>
  );
}
