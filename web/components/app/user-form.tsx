"use client";

import { Input } from "@/components/ui/input";
import { SimpleSelect } from "@/components/app/simple-select";
import { errorMessage } from "@/lib/action-error";
import { useTransition } from "react";
import Link from "next/link";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Save, ArrowLeft, User, Mail, KeyRound, Activity } from "lucide-react";
import { gooeyToast } from "@/components/ui/goey-toaster";
import { Card, CardContent, CardFooter } from "@/components/ui/card";
import { ActionLink } from "@/components/app/action-link";
import { Button } from "@/components/ui/button";
import { Req } from "@/components/ui/label";
import { createUser, updateUser } from "@/lib/actions";
import { useT } from "@/components/i18n-provider";
import { PageHeader } from "@/components/app/page-header";

function makeSchema(isEdit: boolean) {
  return z
    .object({
      name: z.string().trim().min(1, "Nama wajib diisi").max(120, "Nama maksimal 120 karakter"),
      email: z.string().trim().email("Email tidak valid"),
      status: z.enum(["active", "invited", "disabled"]),
      password: z.string(),
    })
    .superRefine((v, ctx) => {
      if (!isEdit && v.password.length < 8) {
        ctx.addIssue({ code: "custom", path: ["password"], message: "Password minimal 8 karakter" });
      }
      if (isEdit && v.password.length > 0 && v.password.length < 8) {
        ctx.addIssue({ code: "custom", path: ["password"], message: "Password minimal 8 karakter" });
      }
    });
}

type FormValues = {
  name: string;
  email: string;
  status: "active" | "invited" | "disabled";
  password: string;
};

export interface UserInitial {
  name: string;
  email: string;
  status: "active" | "invited" | "disabled";
}

const inputCls =
  "h-11 w-full pl-11 pr-4 text-sm disabled:cursor-not-allowed disabled:opacity-60";

export function UserForm({
  mode,
  userId,
  initial,
}: {
  mode: "create" | "edit";
  userId?: string;
  initial?: UserInitial;
}) {
  const t = useT();
  const [pending, start] = useTransition();
  const isEdit = mode === "edit";

  const {
    control,
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(makeSchema(isEdit)),
    defaultValues: {
      name: initial?.name ?? "",
      email: initial?.email ?? "",
      status: initial?.status ?? "active",
      password: "",
    },
  });

  function onSubmit(v: FormValues) {
    start(async () => {
      try {
        if (isEdit && userId) {
          await updateUser(userId, { name: v.name, status: v.status, password: v.password || undefined });
        } else {
          await createUser({ name: v.name, email: v.email, password: v.password });
        }
      } catch (err) {
        const msg = errorMessage(err) ?? t("Gagal menyimpan user");
        if (!msg.includes("NEXT_REDIRECT")) gooeyToast.error(msg);
      }
    });
  }

  return (
    <div className="w-full p-6">
      <Link
        href="/settings/users"
        className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" /> {t("Kembali ke Tim")}
      </Link>

      <PageHeader
        title={isEdit ? t("Edit Anggota Tim") : t("Undang Anggota Tim")}
        description={isEdit ? t("Ubah status atau reset password anggota.") : t("Buat akun untuk anggota tim baru.")}
      />
      <form onSubmit={handleSubmit(onSubmit)}>
        <Card>
          <CardContent className="space-y-6">
            <div>
              <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">{t("Identitas")}</h3>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="name" className="mb-1.5 block text-sm font-medium text-foreground">{t("Nama")} <Req /></label>
                  <div className="relative">
                    <User className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                    <Input id="name" {...register("name")} placeholder="Budi Santoso" className={inputCls} />
                  </div>
                  {errors.name && <p className="mt-1.5 text-xs font-medium text-danger">{t(errors.name.message ?? "")}</p>}
                </div>
                <div>
                  <label htmlFor="email" className="mb-1.5 block text-sm font-medium text-foreground">Email <Req /></label>
                  <div className="relative">
                    <Mail className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                    <Input id="email" {...register("email")} disabled={isEdit} type="email" placeholder="budi@bisnis.com" className={inputCls} />
                  </div>
                  {errors.email && <p className="mt-1.5 text-xs font-medium text-danger">{t(errors.email.message ?? "")}</p>}
                  {isEdit && <p className="mt-1.5 text-xs text-muted-foreground">{t("Email tidak bisa diubah.")}</p>}
                </div>
              </div>
            </div>

            {isEdit && (
              <div className="border-t border-border pt-6">
                <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">{t("Akses")}</h3>
                <div className="sm:max-w-sm">
                  <label htmlFor="status" className="mb-1.5 block text-sm font-medium text-foreground">Status <Req /></label>
                  <div className="relative">
                    <Activity className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                    <Controller
                      control={control}
                      name="status"
                      render={({ field }) => (
                        <SimpleSelect
                          id="status"
                          value={field.value}
                          onChange={field.onChange}
                          options={[
                            { value: "active", label: t("Aktif") },
                            { value: "invited", label: t("Diundang") },
                            { value: "disabled", label: t("Nonaktif") },
                          ]}
                          className={inputCls}
                        />
                      )}
                    />
                  </div>
                </div>
              </div>
            )}

            <div className="border-t border-border pt-6">
              <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                {isEdit ? t("Reset Password") : "Password"}
              </h3>
              <div className="sm:max-w-sm">
                <label htmlFor="password" className="mb-1.5 block text-sm font-medium text-foreground">
                  {isEdit ? t("Password baru") : <>{t("Password awal")} <Req /></>}
                </label>
                <div className="relative">
                  <KeyRound className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                  <Input id="password" {...register("password")} type="password" placeholder="••••••••" className={inputCls} />
                </div>
                {errors.password && <p className="mt-1.5 text-xs font-medium text-danger">{t(errors.password.message ?? "")}</p>}
                <p className="mt-1.5 text-xs text-muted-foreground">
                  {isEdit ? t("Kosongkan jika tidak ingin mengganti password.") : t("Minimal 8 karakter. Beritahu anggota untuk login.")}
                </p>
              </div>
            </div>
          </CardContent>

          <CardFooter className="justify-end gap-2 border-t border-border">
            <ActionLink href="/settings/users" variant="outline" className="px-5">
              {t("Batal")}
            </ActionLink>
            <Button type="submit" size="lg" disabled={pending} className="px-5">
              <Save className="size-4" /> {pending ? t("Menyimpan…") : isEdit ? t("Simpan Perubahan") : t("Buat Akun")}
            </Button>
          </CardFooter>
        </Card>
      </form>
    </div>
  );
}
