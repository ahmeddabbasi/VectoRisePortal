"use client";

import { ChatAccessButton } from "@/components/ChatAccessButton";
import { NotificationAccessButton } from "@/components/NotificationAccessButton";
import { PushBell } from "@/components/PushBell";
import { cn } from "@/lib/cn";

type Props = {
  chatHref: string;
  notificationsHref: string;
  className?: string;
};

export function PortalHeaderActions({ chatHref, notificationsHref, className }: Props) {
  return (
    <div className={cn("flex h-11 shrink-0 items-center gap-2", className)}>
      <PushBell />
      <NotificationAccessButton href={notificationsHref} />
      <ChatAccessButton href={chatHref} variant="grouped" />
    </div>
  );
}
