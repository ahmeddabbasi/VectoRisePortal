"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";

export function useQuery<T>(path: string, fetcher: (fresh: boolean) => Promise<T>) {
  const [data, setData] = useState<T | null>(() => api.peek<T>(path));
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const unsub = api.subscribe((prefix) => {
      if (!path.includes(prefix)) return;
      fetcher(true)
        .then((value) => {
          if (active) {
            setData(value);
            setError(null);
          }
        })
        .catch(() => undefined);
    });

    function load(fresh: boolean) {
      const cached = api.peek<T>(path);
      if (cached && active) setData(cached);
      return fetcher(fresh)
        .then((value) => {
          if (!active) return;
          setData(value);
          setError(null);
        })
        .catch((err: Error) => {
          if (active && !api.peek(path)) setError(err.message);
        });
    }

    load(true);
    const onFocus = () => {
      if (!document.hidden) load(true);
    };
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onFocus);
    return () => {
      active = false;
      unsub();
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onFocus);
    };
  }, [path]);

  return { data, error, ready: data != null };
}
