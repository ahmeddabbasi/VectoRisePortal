"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { readScroll, writeScroll } from "@/lib/viewMemory.mjs";

export function ViewMemory() {
  const pathname = usePathname();
  const scroller = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const node = document.querySelector<HTMLElement>("[data-portal-scroll]");
    scroller.current = node;
    if (!node) return;
    const restore = readScroll(pathname);
    node.scrollTop = restore;
    const onScroll = () => writeScroll(pathname, node.scrollTop);
    node.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      writeScroll(pathname, node.scrollTop);
      node.removeEventListener("scroll", onScroll);
    };
  }, [pathname]);

  return null;
}
