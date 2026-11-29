"use client";

import { useEffect } from "react";

const CHANNEL = "job-tracker:account";

function isAccountMessage(data: unknown): data is { userId: string | null } {
  if (typeof data !== "object" || data === null) return false;
  const { userId } = data as { userId?: unknown };
  return typeof userId === "string" || userId === null;
}

// Keeps open tabs on the signed-in account (SPEC.md US-0, decision log
// 2026-11-29). Each tab posts the userId it was rendered for, on mount and when
// it changes; a tab that receives a different one does a full page load of /,
// which drops all client state of the old account. It never posts in reply,
// so tabs can't answer each other in a loop. The userId is not a secret:
// every request is authorized by the session.
export function AccountSync({ userId }: { userId: string | null }) {
  useEffect(() => {
    // No fallback without BroadcastChannel (decision log).
    if (typeof BroadcastChannel === "undefined") return;

    const channel = new BroadcastChannel(CHANNEL);
    channel.onmessage = (event: MessageEvent<unknown>) => {
      if (!isAccountMessage(event.data)) return;
      // replace, not assign: Back mustn't reopen the old account's page.
      if (event.data.userId !== userId) window.location.replace("/");
    };
    channel.postMessage({ userId });

    // A new userId opens a new channel, so no listener compares against a
    // stale id.
    return () => channel.close();
  }, [userId]);

  return null;
}
