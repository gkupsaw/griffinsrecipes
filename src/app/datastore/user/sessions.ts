import type { KeyValueStorageInterface } from "aws-amplify/utils";
import { decodeJWT } from "aws-amplify/auth";
import {
  cognitoCredentialsProvider,
  cognitoUserPoolsTokenProvider,
} from "aws-amplify/auth/cognito";
import { getGroupIdFromUrl } from "../../routes";

// Amplify remembers one login per browser. This gives every group its own slot,
// so someone can stay signed in to several groups, and the admin has one too.
// A page uses its own group's login if there is one, and the main slot if not.
// The main slot has no prefix, which keeps logins from before this change.

export type Slot = { groupId: string } | "main";

const prefixOf = (slot: Slot) =>
  slot === "main" ? "" : `recipe-groups:session:${slot.groupId}:`;

let active: Slot = "main";

/** Amplify's token storage, pointed at whichever slot is active. */
const slotStorage: KeyValueStorageInterface = {
  async setItem(key, value) {
    localStorage.setItem(prefixOf(active) + key, value);
  },
  async getItem(key) {
    return localStorage.getItem(prefixOf(active) + key);
  },
  async removeItem(key) {
    localStorage.removeItem(prefixOf(active) + key);
  },
  async clear() {
    for (const key of keysIn(active)) localStorage.removeItem(key);
  },
};

function keysIn(slot: Slot): string[] {
  const start = `${prefixOf(slot)}CognitoIdentityServiceProvider.`;
  return Object.keys(localStorage).filter((key) => key.startsWith(start));
}

export function switchToSlot(slot: Slot): void {
  active = slot;
  // Amplify keeps the last login's AWS identity in memory, and would try to use
  // it with the new slot's login.
  void cognitoCredentialsProvider.clearCredentialsAndIdentityId();
  if (keysIn(slot).length === 0) return;
  // Amplify also caches an ID for signed-out visitors and can reuse it for a
  // login. AWS then ties it to that login and refuses it for the next one.
  for (const key of Object.keys(localStorage)) {
    if (key.startsWith("com.amplify.") && key.endsWith(".identityId")) {
      localStorage.removeItem(key);
    }
  }
}

/** Forgets the active slot's login, so a new one can take its place. */
export const clearSlot = () => slotStorage.clear();

export const activeSlot = () => active;

const idTokenIn = (slot: Slot): string | null => {
  const key = keysIn(slot).find((k) => k.endsWith(".idToken"));
  return key === undefined ? null : localStorage.getItem(key);
};

// These two only look at what this browser has saved, so they are instant and
// free, but a saved login may turn out to have expired.

export function groupsWithSavedLogin(): string[] {
  const ids = Object.keys(localStorage).flatMap(
    (key) => key.match(/^recipe-groups:session:([\w-]{22}):/)?.[1] ?? [],
  );
  return [...new Set(ids)].filter((groupId) => idTokenIn({ groupId }) !== null);
}

export function hasSavedAdminLogin(): boolean {
  const token = idTokenIn("main");
  if (token === null) return false;
  try {
    const roles = decodeJWT(token).payload["cognito:groups"];
    return Array.isArray(roles) && roles.includes("ADMINS");
  } catch {
    return false;
  }
}

export const isGroupSlotActive = () => active !== "main";

/** Call once, after Amplify.configure, which would otherwise put its own storage back. */
export function setUpSessions(): void {
  if (typeof window === "undefined") return; // the build renders pages without a browser
  cognitoUserPoolsTokenProvider.setKeyValueStorage(slotStorage);
  const groupId = getGroupIdFromUrl();
  switchToSlot(
    groupId !== null && keysIn({ groupId }).length > 0 ? { groupId } : "main",
  );
}
