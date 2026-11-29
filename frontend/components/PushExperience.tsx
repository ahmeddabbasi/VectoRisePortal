"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { api } from "@/lib/api";
import {
  bannerVisible,
  classifyPlatform,
  deviceLabel,
  dialogVisible,
  notificationState,
  shouldRequestPermission,
} from "@/lib/platform.mjs";
import { PushGate } from "@/components/PushSurfaces";

const ENDPOINT_KEY = "vectorise_push_endpoint";
const SESSION_KEY = "vectorise_push_dismissed";

export type PushState = "ENABLED" | "CAN_ENABLE" | "NEEDS_INSTALL_IOS" | "IOS_TOO_OLD" | "DENIED" | "UNSUPPORTED" | "IN_APP_BROWSER";

export type PlatformFacts = {
  os: "ios" | "android" | "desktop" | "other";
  osVersion: number | null;
  browser: string;
  form: string;
  inAppBrowser: boolean;
  isStandalone: boolean;
  supportsPush: boolean;
  permission: "default" | "granted" | "denied";
  subscribed: boolean;
};

export type PushDevice = {
  id: number;
  device_label: string | null;
  platform: string | null;
  last_used_at: string | null;
  endpoint: string;
};

type BeforeInstall = Event & { prompt: () => Promise<void> };

type PushContextValue = {
  ready: boolean;
  state: PushState | null;
  facts: PlatformFacts | null;
  note: string | null;
  endpoint: string | null;
  devices: PushDevice[];
  devicesNote: string | null;
  bannerOpen: boolean;
  dialogOpen: boolean;
  blocking: boolean;
  canInstall: boolean;
  enable: () => Promise<void>;
  disable: () => Promise<void>;
  sendTest: () => Promise<boolean>;
  refresh: () => void;
  dismissDialog: () => void;
  showGuide: () => void;
  copyLink: () => Promise<void>;
  installApp: () => Promise<void>;
  reloadDevices: () => Promise<void>;
};

const PushContext = createContext<PushContextValue | null>(null);

function readFacts(): PlatformFacts {
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return classifyPlatform({
    userAgent: nav.userAgent,
    platform: nav.platform,
    maxTouchPoints: nav.maxTouchPoints,
    standalone: Boolean(nav.standalone),
    displayMode: window.matchMedia("(display-mode: standalone)").matches ? "standalone" : "browser",
    hasServiceWorker: "serviceWorker" in navigator,
    hasPushManager: "PushManager" in window,
    hasNotification: "Notification" in window,
    permission: "Notification" in window ? Notification.permission : "default",
    subscribed: Boolean(window.localStorage.getItem(ENDPOINT_KEY)),
  }) as PlatformFacts;
}

function keyBytes(value: string) {
  const padded = `${value}${"=".repeat((4 - (value.length % 4)) % 4)}`.replace(/-/g, "+").replace(/_/g, "/");
  const raw = window.atob(padded);
  return Uint8Array.from(raw, (char) => char.charCodeAt(0));
}

export function usePush() {
  const value = useContext(PushContext);
  if (!value) throw new Error("usePush must be used within PushExperience");
  return value;
}

export function PushExperience({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const [ready, setReady] = useState(false);
  const [facts, setFacts] = useState<PlatformFacts | null>(null);
  const [sessionDismissed, setSessionDismissed] = useState(false);
  const [forcedGuide, setForcedGuide] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [devices, setDevices] = useState<PushDevice[]>([]);
  const [devicesNote, setDevicesNote] = useState<string | null>(null);
  const [requireHome, setRequireHome] = useState(false);
  const [installEvent, setInstallEvent] = useState<BeforeInstall | null>(null);
  const synced = useRef(false);
  const factsRef = useRef<PlatformFacts | null>(null);

  const refresh = useCallback(() => {
    const next = readFacts();
    factsRef.current = next;
    setFacts(next);
    setSessionDismissed(window.sessionStorage.getItem(SESSION_KEY) === "1");
    setReady(true);
  }, []);

  useEffect(() => {
    refresh();
    const media = window.matchMedia("(display-mode: standalone)");
    const onMode = () => refresh();
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    media.addEventListener("change", onMode);
    return () => {
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
      media.removeEventListener("change", onMode);
    };
  }, [refresh]);

  useEffect(() => {
    api.pushInstallPolicy().then((policy) => setRequireHome(Boolean(policy.require_home_screen))).catch(() => setRequireHome(false));
  }, []);

  useEffect(() => {
    const onPrompt = (event: Event) => {
      event.preventDefault();
      setInstallEvent(event as BeforeInstall);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    return () => window.removeEventListener("beforeinstallprompt", onPrompt);
  }, []);

  const state = (facts ? notificationState(facts) : null) as PushState | null;
  const endpoint = ready ? window.localStorage.getItem(ENDPOINT_KEY) : null;

  const reloadDevices = useCallback(async () => {
    if (!user) {
      setDevices([]);
      setDevicesNote(null);
      return;
    }
    try {
      setDevices(await api.pushSubscriptions());
      setDevicesNote(null);
    } catch {
      setDevicesNote("Saved devices could not be loaded.");
    }
  }, [user]);

  const subscribe = useCallback(async () => {
    const current = factsRef.current;
    if (!current || current.permission !== "granted" || !current.supportsPush) return;
    const registration = await navigator.serviceWorker.register("/sw.js");
    const existing = await registration.pushManager.getSubscription();
    const subscription = existing || await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: keyBytes((await api.pushPublicKey()).public_key),
    });
    const json = subscription.toJSON();
    if (!json.endpoint || !json.keys?.p256dh || !json.keys.auth) return;
    await api.pushSubscribe({
      endpoint: json.endpoint,
      keys: { p256dh: json.keys.p256dh, auth: json.keys.auth },
      device_label: deviceLabel(current),
      platform: current.os,
    });
    window.localStorage.setItem(ENDPOINT_KEY, json.endpoint);
    refresh();
    await reloadDevices();
  }, [refresh, reloadDevices]);

  useEffect(() => {
    if (!ready || !user || !facts || facts.permission !== "granted" || !facts.supportsPush || synced.current) return;
    synced.current = true;
    subscribe().catch(() => undefined);
  }, [ready, user, facts, subscribe]);

  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    const onMessage = (event: MessageEvent) => {
      if (event.data?.type === "push-subscription-change") subscribe().catch(() => undefined);
    };
    navigator.serviceWorker.addEventListener("message", onMessage);
    return () => navigator.serviceWorker.removeEventListener("message", onMessage);
  }, [subscribe]);

  useEffect(() => {
    reloadDevices().catch(() => undefined);
  }, [reloadDevices]);

  const sendTest = useCallback(async () => {
    const current = window.localStorage.getItem(ENDPOINT_KEY);
    if (!current) {
      setNote("Turn on notifications for this device first.");
      return false;
    }
    try {
      await api.pushTest(current);
      setNote("A test notification was sent.");
      await reloadDevices();
      return true;
    } catch {
      setNote("The test notification could not be sent. Please try again.");
      return false;
    }
  }, [reloadDevices]);

  const enable = useCallback(async () => {
    const current = factsRef.current;
    const currentState = current ? notificationState(current) as PushState : null;
    if (!current || !shouldRequestPermission(currentState, "click")) return;
    setNote(null);
    try {
      const permission = await Notification.requestPermission();
      refresh();
      if (permission !== "granted") return;
      factsRef.current = { ...current, permission: "granted" };
      await subscribe();
      if (current.os === "ios" && current.isStandalone) {
        const sent = await sendTest();
        setNote(sent ? "You're set. Notifications are on for this device." : "Notifications are on, but the test could not be sent.");
      } else {
        setNote("Notifications are on for this device.");
      }
      setForcedGuide(false);
    } catch {
      setNote("Notifications are not available right now.");
    }
  }, [refresh, sendTest, subscribe]);

  const disable = useCallback(async () => {
    const current = window.localStorage.getItem(ENDPOINT_KEY);
    window.localStorage.removeItem(ENDPOINT_KEY);
    refresh();
    try {
      const registration = await navigator.serviceWorker.getRegistration("/sw.js");
      const subscription = await registration?.pushManager.getSubscription();
      await subscription?.unsubscribe();
      if (current) await api.pushUnsubscribe(current);
      await reloadDevices();
      setNote("Notifications are off for this device.");
    } catch {
      setNote("Notifications could not be turned off just now.");
    }
  }, [refresh, reloadDevices]);

  const dismissDialog = useCallback(() => {
    window.sessionStorage.setItem(SESSION_KEY, "1");
    setSessionDismissed(true);
    setForcedGuide(false);
  }, []);

  const showGuide = useCallback(() => {
    window.sessionStorage.removeItem(SESSION_KEY);
    setSessionDismissed(false);
    setForcedGuide(true);
  }, []);

  const copyLink = useCallback(async () => {
    const url = `${window.location.origin}${window.location.pathname}${window.location.search}`;
    const current = factsRef.current;
    const where = current?.os === "android" ? "Chrome" : "Safari";
    try {
      await navigator.clipboard.writeText(url);
      setNote(`Link copied. Open it in ${where}.`);
    } catch {
      setNote(`Copy the address from the browser bar and open it in ${where}.`);
    }
  }, []);

  const installApp = useCallback(async () => {
    if (!installEvent) return;
    await installEvent.prompt();
    setInstallEvent(null);
  }, [installEvent]);

  const signedIn = Boolean(user);
  const bannerOpen = Boolean(ready && state && bannerVisible(state) && ((state !== "CAN_ENABLE" && state !== "DENIED") || signedIn));
  const dialogOpen = Boolean(
    ready && state && dialogVisible(state, sessionDismissed, forcedGuide) && (state !== "CAN_ENABLE" || signedIn),
  );
  const blocking = Boolean(requireHome && facts?.os === "ios" && !facts.isStandalone);

  const value = useMemo<PushContextValue>(() => ({
    ready,
    state,
    facts,
    note,
    endpoint,
    devices,
    devicesNote,
    bannerOpen,
    dialogOpen,
    blocking,
    canInstall: Boolean(installEvent) && facts?.os === "android",
    enable,
    disable,
    sendTest,
    refresh,
    dismissDialog,
    showGuide,
    copyLink,
    installApp,
    reloadDevices,
  }), [
    ready, state, facts, note, endpoint, devices, devicesNote, bannerOpen, dialogOpen, blocking, installEvent,
    enable, disable, sendTest, refresh, dismissDialog, showGuide, copyLink, installApp, reloadDevices,
  ]);

  return (
    <PushContext.Provider value={value}>
      <div inert={blocking ? true : undefined} className={blocking ? "pointer-events-none" : undefined}>{children}</div>
      {blocking ? <PushGate /> : null}
    </PushContext.Provider>
  );
}
