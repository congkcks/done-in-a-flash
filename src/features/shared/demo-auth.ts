import { useEffect, useState } from "react";

import type { LearningLevel } from "@/features/shared/types";

const AUTH_STORAGE_KEY = "vocabup:demo-auth:v1";

export interface DemoAuthSession {
  userId: string;
  signedIn: boolean;
  name: string;
  email: string;
  preferredLevel: LearningLevel;
}

const DEFAULT_SESSION: DemoAuthSession = {
  userId: "guest-local",
  signedIn: false,
  name: "Minh Anh",
  email: "minhanh@vocabup.demo",
  preferredLevel: "A1",
};

const authListeners = new Set<() => void>();
let memoryAuth: DemoAuthSession = DEFAULT_SESSION;
let authHydrated = false;

export function deriveUserIdFromEmail(email: string): string {
  const normalized = email.trim().toLowerCase();
  if (!normalized || normalized === "minhanh@vocabup.demo") {
    return "guest-local";
  }
  return `user:${normalized.replace(/[^a-z0-9@._-]/g, "_")}`;
}

export function getInitialsFromName(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter((p) => p.length > 0);
  if (parts.length === 0) return "VU";
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0] ?? ""}${parts[parts.length - 1]![0] ?? ""}`.toUpperCase();
}

function notifyAuth() {
  for (const listener of authListeners) {
    listener();
  }
}

export function getCurrentAuthSession(): DemoAuthSession {
  if (typeof window !== "undefined" && !authHydrated) {
    return hydrateDemoAuth();
  }
  return memoryAuth;
}

export function hydrateDemoAuth(): DemoAuthSession {
  if (typeof window === "undefined") return memoryAuth;
  if (authHydrated) return memoryAuth;
  authHydrated = true;
  try {
    const raw = window.localStorage.getItem(AUTH_STORAGE_KEY);
    if (raw) {
      const parsed: unknown = JSON.parse(raw);
      if (
        typeof parsed === "object" &&
        parsed !== null &&
        typeof (parsed as DemoAuthSession).signedIn === "boolean" &&
        typeof (parsed as DemoAuthSession).name === "string"
      ) {
        const candidate = parsed as Partial<DemoAuthSession>;
        const email = typeof candidate.email === "string" ? candidate.email : DEFAULT_SESSION.email;
        memoryAuth = {
          userId:
            typeof candidate.userId === "string" && candidate.userId.length > 0
              ? candidate.userId
              : deriveUserIdFromEmail(email),
          signedIn: Boolean(candidate.signedIn),
          name: candidate.name ?? DEFAULT_SESSION.name,
          email,
          preferredLevel: candidate.preferredLevel ?? "A1",
        };
      }
    }
  } catch {
    memoryAuth = DEFAULT_SESSION;
  }
  return memoryAuth;
}

function saveDemoAuth(next: DemoAuthSession): DemoAuthSession {
  memoryAuth = next;
  authHydrated = true;
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors in demo auth
    }
  }
  notifyAuth();
  return next;
}

export function signInDemo(email: string, name?: string): DemoAuthSession {
  const cleanEmail = email.trim() || DEFAULT_SESSION.email;
  const derivedName = name?.trim() || cleanEmail.split("@")[0] || DEFAULT_SESSION.name;
  return saveDemoAuth({
    userId: deriveUserIdFromEmail(cleanEmail),
    signedIn: true,
    name: derivedName,
    email: cleanEmail,
    preferredLevel: memoryAuth.preferredLevel,
  });
}

export function registerDemo(
  name: string,
  email: string,
  preferredLevel: LearningLevel = "A1",
): DemoAuthSession {
  const cleanEmail = email.trim() || DEFAULT_SESSION.email;
  return saveDemoAuth({
    userId: deriveUserIdFromEmail(cleanEmail),
    signedIn: true,
    name: name.trim() || DEFAULT_SESSION.name,
    email: cleanEmail,
    preferredLevel,
  });
}

export function signOutDemo(): DemoAuthSession {
  return saveDemoAuth({
    ...DEFAULT_SESSION,
    signedIn: false,
  });
}

export function subscribeDemoAuth(listener: () => void): () => void {
  authListeners.add(listener);
  return () => {
    authListeners.delete(listener);
  };
}

export function resetDemoAuthForTests(): void {
  memoryAuth = DEFAULT_SESSION;
  authHydrated = false;
}

export function useDemoAuth(): {
  session: DemoAuthSession;
  hydrated: boolean;
} {
  const [hydrated, setHydrated] = useState(false);
  const [session, setSession] = useState<DemoAuthSession>(DEFAULT_SESSION);

  useEffect(() => {
    const current = hydrateDemoAuth();
    setSession(current);
    setHydrated(true);
    const listener = () => setSession(memoryAuth);
    authListeners.add(listener);
    return () => {
      authListeners.delete(listener);
    };
  }, []);

  return { session, hydrated };
}
