"use client";

import { useEffect } from "react";
import { markConversationRead } from "@/lib/actions";
import { NOTIFICATIONS_CHANGED } from "@/components/app/notification-sheet";

// Clears the unread count while the chat is really on screen, not in a background tab.
export function MarkRead({ conversationId, unread }: { conversationId: string; unread: number }) {
  useEffect(() => {
    if (unread <= 0) return;
    const mark = () => {
      if (document.visibilityState !== "visible") return;
      document.removeEventListener("visibilitychange", mark);
      markConversationRead(conversationId)
        .then(() => window.dispatchEvent(new Event(NOTIFICATIONS_CHANGED)))
        .catch(() => {}); // stays unread; the next visit tries again
    };
    mark();
    document.addEventListener("visibilitychange", mark);
    return () => document.removeEventListener("visibilitychange", mark);
  }, [conversationId, unread]);
  return null;
}
