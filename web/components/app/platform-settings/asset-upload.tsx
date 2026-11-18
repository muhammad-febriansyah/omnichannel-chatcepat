"use client";

import { useRef, useState } from "react";
import { ImageIcon, Loader2, Trash2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { gooeyToast } from "@/components/ui/goey-toaster";
import { errorMessage } from "@/lib/action-error";
import { cn } from "@/lib/utils";

// Unggah gambar ke /api/upload → simpan URL hasil. Preview mengikuti bentuk aset
// (logo landscape, ikon persegi, OG 1200×630) supaya admin melihat hasil sebenarnya.
export function AssetUpload({
  label,
  hint,
  value,
  accept,
  shape,
  onChange,
}: {
  label: string;
  hint: string;
  value: string;
  accept: string;
  shape: "logo" | "icon" | "og";
  onChange: (url: string) => void;
}) {
  const ref = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = ""; // izinkan pilih file yang sama lagi
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      gooeyToast.error("Ukuran file maksimal 2 MB");
      return;
    }
    setBusy(true);
    try {
      const job = (async () => {
        const fd = new FormData();
        fd.append("file", file);
        const res = await fetch("/api/upload", { method: "POST", body: fd });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error ?? "Gagal mengunggah");
        return data.url as string;
      })();
      // promise() hanya menampilkan toast (mengembalikan id) — hasil tetap diambil dari job.
      gooeyToast.promise(job, {
        loading: "Mengunggah gambar…",
        success: `${label} terunggah`,
        error: (err: unknown) => errorMessage(err) ?? (err instanceof Error ? err.message : "Gagal mengunggah"),
      });
      onChange(await job);
    } catch {
      /* toast sudah tampil */
    } finally {
      setBusy(false);
    }
  }

  const frame = {
    logo: "h-20 w-full sm:w-44",
    icon: "size-20",
    og: "aspect-[1200/630] w-full sm:w-56",
  }[shape];

  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
      <input ref={ref} type="file" accept={accept} onChange={onFile} className="hidden" />
      <div
        className={cn(
          "relative flex shrink-0 items-center justify-center overflow-hidden rounded-xl border border-dashed border-border",
          "bg-[linear-gradient(45deg,var(--muted)_25%,transparent_25%,transparent_75%,var(--muted)_75%),linear-gradient(45deg,var(--muted)_25%,transparent_25%,transparent_75%,var(--muted)_75%)] bg-[length:16px_16px] bg-[position:0_0,8px_8px]",
          frame,
        )}
      >
        {value ? (
          // eslint-disable-next-line @next/next/no-img-element -- aset brand arbitrer hasil upload
          <img
            src={value}
            alt={label}
            className={cn("size-full", shape === "og" ? "object-cover" : "object-contain p-2")}
          />
        ) : (
          <ImageIcon className="size-6 text-muted-foreground/70" />
        )}
        {busy && (
          <div className="absolute inset-0 grid place-items-center bg-background/70 backdrop-blur-[1px]">
            <Loader2 className="size-5 animate-spin text-primary" />
          </div>
        )}
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium text-foreground">{label}</p>
        <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">{hint}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Button type="button" variant="outline" size="sm" onClick={() => ref.current?.click()} disabled={busy}>
            <Upload className="size-4" /> {value ? "Ganti" : "Unggah"}
          </Button>
          {value && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => onChange("")}
              disabled={busy}
              className="text-muted-foreground hover:text-destructive"
            >
              <Trash2 className="size-4" /> Hapus
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
