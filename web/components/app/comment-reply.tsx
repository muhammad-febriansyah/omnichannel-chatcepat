"use client";

import { useState, useTransition } from "react";
import { Loader2, MessageCircleReply, Send, X } from "lucide-react";
import { errorMessage } from "@/lib/action-error";
import { gooeyToast } from "@/components/ui/goey-toaster";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { replyToComment } from "@/lib/actions";
import { useT } from "@/components/i18n-provider";
import { cn } from "@/lib/utils";

type Mode = "public" | "private";

// Under a Facebook/Instagram comment in the thread: answer it publicly on the post, or
// send the one private DM Meta allows per comment.
export function CommentReplyActions({
  conversationId,
  messageId,
  dmSent,
}: {
  conversationId: string;
  messageId: string;
  dmSent: boolean;
}) {
  const t = useT();
  const [mode, setMode] = useState<Mode | null>(null);
  const [text, setText] = useState("");
  const [pending, start] = useTransition();

  function send() {
    if (!mode || !text.trim()) return;
    const m = mode;
    start(async () => {
      try {
        await gooeyToast.promise(replyToComment(conversationId, messageId, text, m), {
          loading: t("Mengirim…"),
          success: m === "public" ? t("Balasan komentar terkirim ke postingan") : t("DM terkirim ke orang yang berkomentar"),
          error: (e: unknown) => errorMessage(e) ?? t("Gagal membalas komentar"),
        });
        setText("");
        setMode(null);
      } catch {
        /* toast already shows the error */
      }
    });
  }

  if (!mode) {
    return (
      <div className="mt-1.5 flex flex-wrap gap-1.5">
        <button
          type="button"
          onClick={() => setMode("public")}
          className="inline-flex items-center gap-1 rounded-full border border-[#d1d7db] bg-white px-2.5 py-1 text-[11.5px] font-medium text-[#111b21] shadow-sm transition hover:bg-[#f5f6f6] dark:border-[#2a3942] dark:bg-[#202c33] dark:text-[#e9edef]"
        >
          <MessageCircleReply className="size-3.5 text-[#e1306c]" /> {t("Balas komentar")}
        </button>
        <button
          type="button"
          disabled={dmSent}
          title={dmSent ? t("DM untuk komentar ini sudah dikirim") : undefined}
          onClick={() => setMode("private")}
          className="inline-flex items-center gap-1 rounded-full border border-[#d1d7db] bg-white px-2.5 py-1 text-[11.5px] font-medium text-[#111b21] shadow-sm transition hover:bg-[#f5f6f6] disabled:cursor-not-allowed disabled:opacity-50 dark:border-[#2a3942] dark:bg-[#202c33] dark:text-[#e9edef]"
        >
          <Send className="size-3.5 text-[#1877f2]" /> {dmSent ? t("DM terkirim") : t("Balas via DM")}
        </button>
      </div>
    );
  }

  return (
    <div className="mt-1.5 w-full max-w-md space-y-2 rounded-[16px] border border-border bg-card p-2.5 shadow-sm">
      <div className="flex items-center justify-between gap-2">
        <span className={cn("text-[11.5px] font-semibold", mode === "public" ? "text-[#e1306c]" : "text-[#1877f2]")}>
          {mode === "public" ? t("Balasan publik di bawah komentar") : t("DM pribadi ke orang yang berkomentar")}
        </span>
        <button
          type="button"
          aria-label={t("Batal")}
          onClick={() => setMode(null)}
          className="grid size-6 place-items-center rounded-full text-muted-foreground hover:bg-muted"
        >
          <X className="size-3.5" />
        </button>
      </div>
      <Textarea
        value={text}
        autoFocus
        rows={2}
        maxLength={2000}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            send();
          }
        }}
        placeholder={mode === "public" ? t("Tulis balasan yang tampil di postingan…") : t("Tulis pesan pribadi…")}
        className="w-full p-2.5 text-sm"
      />
      <p className="text-[11px] leading-snug text-muted-foreground">
        {mode === "public"
          ? t("Tampil publik di bawah komentar. Jangan tulis data pribadi.")
          : t("Meta hanya mengizinkan 1 DM per komentar (maks. 7 hari).")}
      </p>
      <div className="flex justify-end">
        <Button size="sm" onClick={send} disabled={pending || !text.trim()}>
          {pending ? <Loader2 className="size-3.5 animate-spin" /> : <Send className="size-3.5" />}
          {mode === "public" ? t("Kirim balasan") : t("Kirim DM")}
        </Button>
      </div>
    </div>
  );
}
