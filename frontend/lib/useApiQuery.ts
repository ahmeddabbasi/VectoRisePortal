"use client";

import { DependencyList, useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";

type Options = {
  /** Revalidate in background when initial cache exists. Default true. */
  revalidate?: boolean;
};

/** A local update must not discard the first successful load when the page is still empty. */
export function keepLoadedResult<T>(current: T | null, result: T, generationChanged: boolean): T | null {
  if (!generationChanged) return result;
  return current == null ? result : current;
}

export function useApiQuery<T>(
  fetcher: () => Promise<T>,
  initial: () => T | null = () => null,
  deps: DependencyList = [],
  options: Options = {},
) {
  const { revalidate = true } = options;
  const initialData = initial();
  const hadInitial = useRef(initialData !== null);
  const [data, setState] = useState<T | null>(initialData);
  const [loading, setLoading] = useState(!hadInitial.current);
  const [updating, setUpdating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const generation = useRef(0);
  const [attempt, setAttempt] = useState(0);
  const fetcherRef = useRef(fetcher);
  fetcherRef.current = fetcher;

  function setData(value: T | null | ((current: T | null) => T | null)) {
    generation.current += 1;
    setState(value);
  }

  function retry() {
    hadInitial.current = false;
    setError(null);
    setAttempt((count) => count + 1);
  }

  useEffect(() => {
    if (!revalidate && hadInitial.current) return;

    let active = true;
    const mine = ++generation.current;
    if (!hadInitial.current) setLoading(true);
    else setUpdating(true);

    fetcherRef.current()
      .then((result) => {
        if (!active) return;
        if (mine !== generation.current) {
          setState((current) => keepLoadedResult(current, result, true));
          if (!hadInitial.current) {
            setError(null);
            hadInitial.current = true;
          }
          return;
        }
        setState(result);
        setError(null);
        hadInitial.current = true;
      })
      .catch((err: Error) => {
        if (!active) return;
        if (!hadInitial.current) setError(err.message || "Failed to load");
      })
      .finally(() => {
        if (!active) return;
        setLoading(false);
        setUpdating(false);
      });

    return () => {
      active = false;
    };
  }, [...deps, attempt]);

  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState === "hidden") return;
      setUpdating(true);
      fetcherRef.current()
        .then((result) => {
          setState(result);
          setError(null);
          hadInitial.current = true;
        })
        .catch(() => undefined)
        .finally(() => setUpdating(false));
    };
    let timerNotify = 0;
    const unsubscribe = api.subscribe(() => {
      window.clearTimeout(timerNotify);
      timerNotify = window.setTimeout(refresh, 250);
    });
    window.addEventListener("focus", refresh);
    window.addEventListener("online", refresh);
    document.addEventListener("visibilitychange", refresh);
    const timer = window.setInterval(refresh, 45_000);
    return () => {
      unsubscribe();
      window.removeEventListener("focus", refresh);
      window.removeEventListener("online", refresh);
      document.removeEventListener("visibilitychange", refresh);
      window.clearInterval(timer);
      window.clearTimeout(timerNotify);
    };
  }, deps);

  return { data, loading, updating, error, setData, retry };
}

/** Shorthand: hydrate from api.getCached(path) then revalidate in background. */
export function useCachedQuery<T>(cachePath: string, fetcher: () => Promise<T>, deps: DependencyList = []) {
  return useApiQuery(fetcher, () => api.getCached<T>(cachePath), deps);
}
