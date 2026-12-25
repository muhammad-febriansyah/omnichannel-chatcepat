import { requireSession } from "@/lib/session";
import { listAuditLogs } from "@/lib/platform-stats";
import { Card, CardContent } from "@/components/ui/card";
import { ActivityTable } from "@/components/app/activity-table";
import { PageHeader } from "@/components/app/page-header";

export default async function PlatformActivityPage() {
  await requireSession();
  const logs = await listAuditLogs(500);

  return (
    <div className="p-6">
      <PageHeader title="Log Aktivitas" description="Jejak aksi penting admin platform." />

      <Card>
        <CardContent className="pt-6">
          <ActivityTable rows={logs} />
        </CardContent>
      </Card>
    </div>
  );
}
