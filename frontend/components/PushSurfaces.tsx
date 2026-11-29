"use client";

import { useEffect, useRef } from "react";
import { PushState, usePush } from "@/components/PushExperience";
import { deniedSteps, inAppAdvice, installSteps } from "@/lib/platform.mjs";

function ShareMark({ top }: { top: boolean }) {
  return (
    <svg viewBox="0 0 88 140" className="h-36 w-24 shrink-0" aria-hidden="true">
      <rect x="8" y="4" width="72" height="132" rx="16" fill="#0f1c2e" />
      <rect x="16" y="18" width="56" height="96" rx="8" fill="#eef4fb" />
      <rect x={top ? 54 : 36} y={top ? 22 : 100} width="16" height="16" rx="4" fill="#b6e23a" />
      <path d={top ? "M62 33 v-6 M59 30 h6" : "M44 108 v-6 M41 105 h6"} stroke="#0f1c2e" strokeWidth="1.6" />
    </svg>
  );
}

function Steps({ items }: { items: string[] }) {
  return (
    <ol className="space-y-2 text-sm text-[#0f1c2e]">
      {items.map((item, index) => (
        <li key={item} className="flex gap-3">
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#0f1c2e] text-xs font-semibold text-white">{index + 1}</span>
          <span className="pt-0.5 leading-5">{item}</span>
        </li>
      ))}
    </ol>
  );
}

function focusable(root: HTMLElement) {
  return Array.from(root.querySelectorAll<HTMLElement>("button, a[href], input, [tabindex]:not([tabindex='-1'])")).filter((item) => !item.hasAttribute("disabled"));
}

export function PushSurfaces() {
  const push = usePush();
  const dialogRef = useRef<HTMLDivElement>(null);
  const facts = push.facts;
  const state = push.state;

  useEffect(() => {
    if (!push.dialogOpen && !push.blocking) return;
    const node = dialogRef.current;
    const first = node ? focusable(node)[0] : null;
    first?.focus();
  }, [push.dialogOpen, push.blocking, state]);

  function onDialogKey(event: React.KeyboardEvent<HTMLDivElement>) {
    if (event.key === "Escape" && !push.blocking) {
      event.preventDefault();
      push.dismissDialog();
      return;
    }
    if (event.key !== "Tab" || !dialogRef.current) return;
    const items = focusable(dialogRef.current);
    if (!items.length) return;
    const first = items[0];
    const last = items[items.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  if (!push.ready || !facts || !state || push.blocking) return <p className="sr-only" aria-live="polite">{push.note || ""}</p>;

  const guide = state === "NEEDS_INSTALL_IOS" || state === "IN_APP_BROWSER";
  const denied = state === "DENIED";
  const tooOld = state === "IOS_TOO_OLD";

  return (
    <>
      <p className="sr-only" aria-live="polite">{push.note || ""}</p>
        <>
          <div className={`relative z-10 grid transition-[grid-template-rows,opacity] duration-300 ${push.bannerOpen ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"}`} aria-hidden={!push.bannerOpen}>
            <div className="overflow-hidden">
              <div className="px-4 pt-4 sm:px-5 md:px-10 lg:pl-12 lg:pr-44 lg:pt-8">
                <div className="flex w-full flex-col items-stretch gap-3 rounded-2xl border border-[#0f1c2e]/10 bg-white/95 px-4 py-3 shadow-nav backdrop-blur-2xl sm:flex-row sm:items-center" role="region" aria-label="Notifications">
                  <p className="min-w-0 flex-1 text-sm leading-5">{bannerCopy(state, facts)}</p>
                  <div className="flex shrink-0 flex-wrap gap-2">
                    {state === "CAN_ENABLE" ? <button type="button" className="btn-primary" onClick={push.enable}>Enable</button> : null}
                    {state === "DENIED" ? <button type="button" className="btn-secondary" onClick={push.refresh}>I&apos;ve turned it on</button> : null}
                    {state === "NEEDS_INSTALL_IOS" ? <button type="button" className="btn-primary" onClick={push.showGuide}>Show the steps</button> : null}
                    {state === "IN_APP_BROWSER" ? <button type="button" className="btn-primary" onClick={push.copyLink}>Copy link</button> : null}
                    {push.canInstall && state === "CAN_ENABLE" ? <button type="button" className="btn-secondary" onClick={push.installApp}>Install app</button> : null}
                  </div>
                </div>
              </div>
            </div>
          </div>
          {push.dialogOpen ? (
            <div className="fixed inset-0 z-[70] flex items-end justify-center bg-[#0f1c2e]/40 p-4 sm:items-center" role="presentation">
              <div ref={dialogRef} className="w-full max-w-lg rounded-3xl bg-white p-6 shadow-nav" role="dialog" aria-modal="true" aria-labelledby="push-dialog-title" onKeyDown={onDialogKey}>
                {state === "CAN_ENABLE" ? (
                  <>
                    <h2 id="push-dialog-title" className="font-display text-xl">Stay up to date</h2>
                    <p className="mt-2 text-sm text-muted-foreground">Allow notifications to hear about new tasks, reviews, and updates on this device.</p>
                    <div className="mt-5 flex flex-wrap gap-3">
                      <button type="button" className="btn-primary" onClick={push.enable}>Enable notifications</button>
                      <button type="button" className="btn-secondary" onClick={push.dismissDialog}>Not now</button>
                    </div>
                  </>
                ) : null}
                {guide ? <GuideBody state={state} facts={facts} /> : null}
                {denied ? (
                  <>
                    <h2 id="push-dialog-title" className="font-display text-xl">Notifications are blocked</h2>
                    <p className="mt-2 text-sm text-muted-foreground">This browser will not ask again. Allow VectoRise in its settings, then check again.</p>
                    <div className="mt-4"><Steps items={deniedSteps(facts)} /></div>
                    <div className="mt-5 flex flex-wrap gap-3">
                      <button type="button" className="btn-primary" onClick={push.refresh}>I&apos;ve turned it on</button>
                      <button type="button" className="btn-secondary" onClick={push.dismissDialog}>Close</button>
                    </div>
                  </>
                ) : null}
                {tooOld && !guide ? (
                  <>
                    <h2 id="push-dialog-title" className="font-display text-xl">A newer iPhone system is needed</h2>
                    <p className="mt-2 text-sm text-muted-foreground">Notifications on iPhone need iOS 16.4 or newer. Update this iPhone in Settings, then add VectoRise to your Home Screen.</p>
                    <button type="button" className="btn-secondary mt-5" onClick={push.dismissDialog}>Close</button>
                  </>
                ) : null}
                {state === "UNSUPPORTED" ? (
                  <>
                    <h2 id="push-dialog-title" className="font-display text-xl">Notifications are not available here</h2>
                    <p className="mt-2 text-sm text-muted-foreground">Use Chrome on a computer or Android, or Safari on an iPhone with the portal added to the Home Screen.</p>
                    <button type="button" className="btn-secondary mt-5" onClick={push.dismissDialog}>Close</button>
                  </>
                ) : null}
                {push.note ? <p className="mt-3 text-sm text-muted-foreground" role="status">{push.note}</p> : null}
              </div>
            </div>
          ) : null}
        </>
    </>
  );
}

export function PushGate() {
  const push = usePush();
  const dialogRef = useRef<HTMLDivElement>(null);
  const facts = push.facts;
  const state = push.state;

  useEffect(() => {
    const node = dialogRef.current;
    if (!node) return;
    focusable(node)[0]?.focus();
  }, [state]);

  function onDialogKey(event: React.KeyboardEvent<HTMLDivElement>) {
    if (event.key !== "Tab" || !dialogRef.current) return;
    const items = focusable(dialogRef.current);
    if (!items.length) return;
    const first = items[0];
    const last = items[items.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  if (!facts || !state) return null;
  return (
    <div className="fixed inset-0 z-[80] flex items-end justify-center bg-[#eef4fb] p-4 sm:items-center">
      <Guide state={state} facts={facts} onKeyDown={onDialogKey} dialogRef={dialogRef} />
    </div>
  );
}

function bannerCopy(state: PushState, facts: { os: string }) {
  if (state === "NEEDS_INSTALL_IOS") return "On iPhone, notifications need VectoRise on your Home Screen.";
  if (state === "IOS_TOO_OLD") return "Notifications need iOS 16.4 or newer. You can update this iPhone in Settings.";
  if (state === "IN_APP_BROWSER") return inAppAdvice(facts);
  if (state === "DENIED") return "Notifications are blocked for this site. The browser cannot ask again until you allow them in settings.";
  return "Turn on notifications to get task updates and reviews on this device.";
}

function GuideBody({ state, facts, blocking = false }: { state: PushState; facts: Parameters<typeof installSteps>[0]; blocking?: boolean }) {
  if (state === "IOS_TOO_OLD") {
    return (
      <>
        <h2 id="push-dialog-title" className="font-display text-xl">A newer iPhone system is needed</h2>
        <p className="mt-2 text-sm text-muted-foreground">Notifications on iPhone need iOS 16.4 or newer. Update this iPhone in Settings, then add VectoRise to your Home Screen.</p>
      </>
    );
  }
  if (state === "IN_APP_BROWSER") {
    return (
      <>
        <h2 id="push-dialog-title" className="font-display text-xl">Open VectoRise in your browser</h2>
        <p className="mt-2 text-sm text-muted-foreground">{inAppAdvice(facts)}</p>
        <div className="mt-5">{blocking ? <CopyOnly /> : <CopyActions />}</div>
      </>
    );
  }
  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
      <ShareMark top={facts.form === "ipad" || facts.browser === "chrome"} />
      <div className="min-w-0 flex-1">
        <h2 id="push-dialog-title" className="font-display text-xl">Install VectoRise to get notifications</h2>
        <p className="mt-2 text-sm text-muted-foreground">iPhone only delivers notifications from the Home Screen app.</p>
        <div className="mt-4"><Steps items={installSteps(facts)} /></div>
        {blocking ? null : <div className="mt-5"><GuideActions /></div>}
      </div>
    </div>
  );
}

function GuideActions() {
  const push = usePush();
  return (
    <div className="flex flex-wrap gap-3">
      <button type="button" className="btn-secondary" onClick={push.dismissDialog}>Remind me later</button>
      <button type="button" className="btn-secondary" onClick={push.showGuide}>Show me again</button>
    </div>
  );
}

function CopyActions() {
  const push = usePush();
  return (
    <div className="flex flex-wrap gap-3">
      <button type="button" className="btn-primary" onClick={push.copyLink}>Copy link</button>
      <button type="button" className="btn-secondary" onClick={push.dismissDialog}>Remind me later</button>
    </div>
  );
}

function CopyOnly() {
  const push = usePush();
  return <button type="button" className="btn-primary" onClick={push.copyLink}>Copy link</button>;
}

function Guide({
  state,
  facts,
  onKeyDown,
  dialogRef,
}: {
  state: PushState;
  facts: Parameters<typeof installSteps>[0];
  blocking?: boolean;
  onKeyDown: (event: React.KeyboardEvent<HTMLDivElement>) => void;
  dialogRef: React.RefObject<HTMLDivElement | null>;
}) {
  return (
    <div ref={dialogRef} className="w-full max-w-lg rounded-3xl bg-white p-6 shadow-nav" role="dialog" aria-modal="true" aria-labelledby="push-dialog-title" onKeyDown={onKeyDown}>
      <GuideBody state={state} facts={facts} blocking />
      <p className="mt-4 text-sm text-muted-foreground">The portal in the browser tab stays closed until VectoRise is on your Home Screen. Open the icon you add, then sign in there.</p>
    </div>
  );
}
