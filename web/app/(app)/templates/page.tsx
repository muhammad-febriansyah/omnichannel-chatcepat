import { errorMessage } from "@/lib/action-error";
import { Plus, FileText, FileStack } from "lucide-react";
import { requirePageAbility } from "@/lib/session";
import { listWaTemplates, type WaTemplatesResult } from "@/lib/wa-templates";
import { PageHeader } from "@/components/app/page-header";
import { WaTemplatesTable } from "@/components/app/templates-tables";
import { EmptyState } from "@/components/app/empty-state";
import { ActionLink } from "@/components/app/action-link";
import { Card, CardContent } from "@/components/ui/card";
import { getT } from "@/lib/i18n/server";

async function loadWaTemplates(tenantId: string | null): Promise<WaTemplatesResult> {
  if (!tenantId) return { templates: [], errors: [] };
  try {
    return await listWaTemplates(tenantId);
  } catch (e) {
    return { templates: [], errors: [errorMessage(e) ?? "Gagal memuat template WhatsApp"] };
  }
}

export default async function TemplatesPage() {
  const session = await requirePageAbility("broadcast.manage");
  const { templates: waTemplates, errors: waErrors } = await loadWaTemplates(session.tenantId);
  const t = await getT();

  return (
    <div className="p-6">
      <PageHeader
        icon={FileText}
        title={t("Template Pesan")}
        description={t("{a} template WhatsApp. Pesan pertama dan broadcast WA Official wajib memakai template yang disetujui Meta.", { a: waTemplates.length })}
        actions={
          <ActionLink href="/templates/new">
            <Plus className="size-4" /> {t("Template Baru")}
          </ActionLink>
        }
      />

      <Card>
        <CardContent className="pt-6">
          {waTemplates.length === 0 && waErrors.length === 0 ? (
            <EmptyState
              icon={FileStack}
              title={t("Belum ada template")}
              description={t("Buat template, tunggu disetujui Meta, lalu pakai untuk broadcast.")}
              action={
                <ActionLink href="/templates/new">
                  <Plus className="size-4" /> {t("Buat template pertama")}
                </ActionLink>
              }
            />
          ) : (
            <div className="space-y-6">
              {/* WhatsApp HSM — dibaca langsung dari WABA tiap channel WA Official (status Meta) */}
              <section>
                <h2 className="mb-3 text-sm font-semibold text-foreground">{t("Template WhatsApp (Meta)")}</h2>
                {waErrors.length > 0 && (
                  <p className="mb-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">
                    {t("Sebagian template gagal dimuat dari Meta:")} {waErrors.join("; ")}
                  </p>
                )}
                <WaTemplatesTable
                  rows={waTemplates.map((w) => ({
                    key: `${w.channelId}:${w.id || w.name}:${w.language}`,
                    name: w.name,
                    language: w.language,
                    category: w.category,
                    status: w.status,
                    body: w.body,
                    channelName: w.channelName,
                    buttons: w.buttons,
                    rejectedReason: w.rejectedReason,
                    headerFormat: w.headerFormat,
                    headerText: w.headerText,
                    headerExample: w.headerExample,
                    footer: w.footer,
                  }))}
                />
              </section>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
