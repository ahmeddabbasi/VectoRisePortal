"use client";

import { useEffect, useState } from "react";

type Toast = { id: number; text: string; undo?: () => void };

let pushToast: ((toast: Omit<Toast, "id">) => void) | null = null;

export function showToast(text: string, undo?: () => void) {
  pushToast?.({ text, undo });
}

export function ActionToast() {
  const [toasts, setToasts] = useState<Toast[]>([]);
  useEffect(() => {
    pushToast = (toast) => {
      const id = Date.now() + Math.random();
      setToasts((current) => [...current, { ...toast, id }]);
      window.setTimeout(() => setToasts((current) => current.filter((item) => item.id !== id)), 5000);
    };
    return () => {
      pushToast = null;
    };
  }, []);
  if (!toasts.length) return null;
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-4 z-50 flex flex-col items-center gap-2 px-4">
      {toasts.map((toast) => (
        <div key={toast.id} className="pointer-events-auto flex max-w-md items-center gap-3 rounded-2xl bg-[#0f1c2e] px-4 py-3 text-sm text-white shadow-lg" role="status">
          <span>{toast.text}</span>
          {toast.undo ? (
            <button
              type="button"
              className="underline"
              onClick={() => {
                toast.undo?.();
                setToasts((current) => current.filter((item) => item.id !== toast.id));
              }}
            >
              Undo
            </button>
          ) : null}
        </div>
      ))}
    </div>
  );
}
