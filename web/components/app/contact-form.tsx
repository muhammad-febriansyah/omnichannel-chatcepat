"use client";

import { Req } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { SimpleSelect } from "@/components/app/simple-select";
import { errorMessage } from "@/lib/action-error";
import { useTransition } from "react";
import Link from "next/link";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Save, ArrowLeft, User, Phone, ShieldCheck, Tags } from "lucide-react";
import { gooeyToast } from "@/components/ui/goey-toaster";
import { Card, CardContent, CardFooter } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ActionLink } from "@/components/app/action-link";
import { createContact, updateContact } from "@/lib/actions";
import { useT } from "@/components/i18n-provider";
import { PageHeader } from "@/components/app/page-header";

const schema = z
  .object({
    name: z.string().trim().max(120, "Nama maksimal 120 karakter").optional().or(z.literal("")),
    phone: z
      .string()
      .trim()
      .max(32, "Nomor maksimal 32 karakter")
      .regex(/^[0-9+\-\s]*$/, "Nomor hanya boleh angka, +, -, spasi")
      .optional()
      .or(z.literal("")),
    optInStatus: z.enum(["opted_in", "opted_out", "unknown"]),
    tags: z.string().optional(),
  })
  .refine((d) => (d.name && d.name.trim()) || (d.phone && d.phone.trim()), {
    message: "Nama atau nomor telepon wajib diisi",
    path: ["name"],
  });

type Values = z.infer<typeof schema>;

export interface ContactInitial {
  name: string;
  phone: string;
  optInStatus: "opted_in" | "opted_out" | "unknown";
  tags: string[];
}

const inputCls =
  "h-11 w-full pl-11 pr-4 text-sm";

export function ContactForm({
  mode,
  contactId,
  initial,
}: {
  mode: "create" | "edit";
  contactId?: string;
  initial?: ContactInitial;
}) {
  const [pending, start] = useTransition();
  const tr = useT();
  const {
    control,
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: initial?.name ?? "",
      phone: initial?.phone ?? "",
      optInStatus: initial?.optInStatus ?? "unknown",
      tags: (initial?.tags ?? []).join(", "),
    },
  });

  function onSubmit(v: Values) {
    const payload = {
      name: v.name ?? "",
      phone: v.phone ?? "",
      optInStatus: v.optInStatus,
      tags: (v.tags ?? "").split(",").map((t) => t.trim()).filter(Boolean),
    };
    start(async () => {
      try {
        if (mode === "edit" && contactId) await updateContact(contactId, payload);
        else await createContact(payload);
      } catch (err) {
        const msg = errorMessage(err) ?? tr("Gagal menyimpan kontak");
        if (!msg.includes("NEXT_REDIRECT")) gooeyToast.error(msg);
      }
    });
  }

  return (
    <div className="w-full p-6">
      <Link
        href="/contacts"
        className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" /> {tr("Kembali ke Kontak")}
      </Link>

      <PageHeader
        title={mode === "edit" ? tr("Edit Kontak") : tr("Kontak Baru")}
        description={mode === "edit" ? tr("Perbarui data kontak di workspace kamu.") : tr("Tambahkan kontak baru ke workspace kamu.")}
      />
      <form onSubmit={handleSubmit(onSubmit)}>
        <Card>
          <CardContent className="space-y-6">
            {/* Identitas */}
            <div>
              <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">{tr("Identitas")}</h3>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="name" className="mb-1.5 block text-sm font-medium text-foreground">
                    {tr("Nama")}
                  </label>
                  <div className="relative">
                    <User className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                    <Input id="name" {...register("name")} placeholder="Budi Santoso" className={inputCls} />
                  </div>
                  {errors.name && <p className="mt-1.5 text-xs font-medium text-danger">{tr(errors.name.message ?? "")}</p>}
                </div>
                <div>
                  <label htmlFor="phone" className="mb-1.5 block text-sm font-medium text-foreground">
                    {tr("Nomor Telepon")}
                  </label>
                  <div className="relative">
                    <Phone className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                    <Input id="phone" {...register("phone")} inputMode="tel" placeholder="628123456789" className={inputCls} />
                  </div>
                  {errors.phone && <p className="mt-1.5 text-xs font-medium text-danger">{tr(errors.phone.message ?? "")}</p>}
                </div>
              </div>
              <p className="mt-2 text-xs text-muted-foreground"><Req /> {tr("Isi minimal salah satu: nama atau nomor telepon.")}</p>
            </div>

            {/* Consent & segmentasi */}
            <div className="border-t border-border pt-6">
              <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                {tr("Consent & Segmentasi")}
              </h3>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="optInStatus" className="mb-1.5 block text-sm font-medium text-foreground">
                    {tr("Status Opt-in")}
                  </label>
                  <div className="relative">
                    <ShieldCheck className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                    <Controller
                      control={control}
                      name="optInStatus"
                      render={({ field }) => (
                        <SimpleSelect
                          id="optInStatus"
                          value={field.value}
                          onChange={field.onChange}
                          options={[
                            { value: "unknown", label: tr("Belum diketahui") },
                            { value: "opted_in", label: tr("Opted-in (boleh broadcast)") },
                            { value: "opted_out", label: tr("Opted-out (jangan broadcast)") },
                          ]}
                          className={inputCls}
                        />
                      )}
                    />
                  </div>
                  <p className="mt-1.5 text-xs text-muted-foreground">
                    {tr("Set Opted-in hanya jika kontak benar-benar setuju dihubungi.")}
                  </p>
                </div>
                <div>
                  <label htmlFor="tags" className="mb-1.5 block text-sm font-medium text-foreground">
                    {tr("Tag")}
                  </label>
                  <div className="relative">
                    <Tags className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                    <Input id="tags" {...register("tags")} placeholder="jakarta, reseller" className={inputCls} />
                  </div>
                  <p className="mt-1.5 text-xs text-muted-foreground">{tr("Pisahkan dengan koma.")}</p>
                </div>
              </div>
            </div>
          </CardContent>

          <CardFooter className="justify-end gap-2 border-t border-border">
            <ActionLink href="/contacts" variant="outline" className="px-5">
              {tr("Batal")}
            </ActionLink>
            <Button type="submit" size="lg" disabled={pending} className="px-5">
              <Save className="size-4" /> {pending ? tr("Menyimpan…") : tr("Simpan Kontak")}
            </Button>
          </CardFooter>
        </Card>
      </form>
    </div>
  );
}
