"use server";
// Recent Facebook Page / Instagram posts for the comment-trigger post picker in the
// flow builder. Picking from a list avoids pasting IDs by hand — an Instagram URL
// only shows the shortcode, never the media ID that comment webhooks carry.
import { requireSession } from "@/lib/session";
import { requireAbility } from "@/lib/rbac";
import { userError } from "@/lib/action-error";
import { fetchRecentPosts, metaAccount, type SocialPost } from "@/lib/meta-posts";

export async function listChannelPosts(channelId: string): Promise<SocialPost[]> {
  const session = await requireSession();
  requireAbility(session, "flow.manage");
  if (!session.tenantId) throw userError("Tenant tidak ditemukan");
  const acc = await metaAccount(session.tenantId, channelId);
  if (!acc) throw userError("Akun Facebook/Instagram tidak ditemukan");
  if (!acc.token) throw userError("Token akun kosong. Hubungkan ulang akun ini.");
  try {
    return await fetchRecentPosts(acc);
  } catch (e) {
    throw userError(`Gagal mengambil postingan: ${e instanceof Error ? e.message : ""}`);
  }
}
