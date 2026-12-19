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
  const [error, setError] = useState<string | null>(null);
  const generation = useRef(0);
  const [attempt, setAttempt] = useState(0);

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

    fetcher()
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
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [...deps, attempt]);

  return { data, loading, error, setData, retry };
}

/** Shorthand: hydrate from api.getCached(path) then revalidate in background. */
export function useCachedQuery<T>(cachePath: string, fetcher: () => Promise<T>, deps: DependencyList = []) {
  return useApiQuery(fetcher, () => api.getCached<T>(cachePath), deps);
}
