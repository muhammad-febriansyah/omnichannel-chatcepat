import { requireSession } from "@/lib/session";
import { listAllUsers } from "@/lib/platform-stats";
import { Card, CardContent } from "@/components/ui/card";
import { PlatformUsersTable } from "@/components/app/platform-users-table";
import { PageHeader } from "@/components/app/page-header";

export default async function PlatformUsersPage() {
  await requireSession();
  const users = await listAllUsers(500);
  const active = users.filter((u) => u.status === "active").length;

  return (
    <div className="p-6">
      <PageHeader title="Pengguna" description={`${users.length} pengguna · ${active} aktif — seluruh tenant.`} />

      <Card>
        <CardContent className="pt-6">
          <PlatformUsersTable rows={users} />
        </CardContent>
      </Card>
    </div>
  );
}
