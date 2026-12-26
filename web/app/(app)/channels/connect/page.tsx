import { waUnofficialEnabled } from "@/lib/channel-policy";
import { channelUsage } from "@/lib/entitlements";
import { requirePageAbility } from "@/lib/session";
import { ConnectChannelForm } from "./connect-channel";

export default async function ConnectChannelPage() {
  const session = await requirePageAbility("channel.connect");
  return <ConnectChannelForm waUnofficialEnabled={waUnofficialEnabled()} usage={await channelUsage(session)} />;
}
