import { and, desc, eq } from "drizzle-orm";
import { Plus, Upload, Link2, Users } from "lucide-react";
import { db } from "@/lib/db";
import { contacts } from "@/lib/db/schema";
import { requirePageAbility } from "@/lib/session";
import { ContactsTable, type ContactRow } from "@/components/app/contacts-table";
import { PageHeader } from "@/components/app/page-header";
import { ActionLink } from "@/components/app/action-link";
import { Card, CardContent } from "@/components/ui/card";
import { getT } from "@/lib/i18n/server";

async function load(tenantId: string | null): Promise<ContactRow[]> {
  if (!tenantId) return [];
  try {
    const rows = await db.query.contacts.findMany({
      where: and(eq(contacts.tenantId, tenantId)),
      orderBy: [desc(contacts.createdAt)],
      limit: 200,
    });
    return rows.map((c) => ({
      id: c.id,
      name: c.name,
      phone: c.phone,
      optInStatus: c.optInStatus,
      optInSource: c.optInSource,
      tags: (Array.isArray(c.tags) ? c.tags : []).filter(Boolean),
    }));
  } catch {
    return [];
  }
}

export default async function ContactsPage() {
  const session = await requirePageAbility("contact.view");
  const rows = await load(session.tenantId);
  const t = await getT();

  return (
    <div className="p-6">
      <PageHeader
        icon={Users}
        title={t("Kontak")}
        description={t("{n} kontak", { n: rows.length })}
        actions={
          <>
            <ActionLink href="/contacts/acquire" variant="outline">
              <Link2 className="size-4" /> {t("Akuisisi")}
            </ActionLink>
            <ActionLink href="/contacts/import" variant="outline">
              <Upload className="size-4" /> {t("Import")}
            </ActionLink>
            <ActionLink href="/contacts/new">
              <Plus className="size-4" /> {t("Kontak Baru")}
            </ActionLink>
          </>
        }
      />

      <Card>
        <CardContent className="pt-6">
          <ContactsTable rows={rows} />
        </CardContent>
      </Card>
    </div>
  );
}
