import { fetchAuthSession, signIn, signOut } from "aws-amplify/auth";
import {
  activeSlot,
  clearSlot,
  groupsWithSavedLogin,
  hasSavedAdminLogin,
  isGroupSlotActive,
  switchToSlot,
  type Slot,
} from "./sessions";

/** Who is using the site. AWS enforces this too, so it only decides what to show. */
export type Access =
  { role: "visitor" } | { role: "admin" } | { role: "group"; groupId: string };

export const VISITOR: Access = { role: "visitor" };

/** The Cognito login behind a group's password. People never see or type it. */
export function groupLoginEmail(groupId: string): string {
  // Cognito ignores case in emails but group IDs don't, so spell the ID in hex.
  const hex = Array.from(groupId, (c) => c.charCodeAt(0).toString(16)).join("");
  return `${hex}@groups.griffinkupsaw.com`;
}

async function readAccess(forceRefresh: boolean): Promise<Access | null> {
  const { tokens } = await fetchAuthSession({ forceRefresh });
  const claims = tokens?.idToken?.payload;
  if (!claims) return VISITOR;

  const cognitoGroups = claims["cognito:groups"];
  if (Array.isArray(cognitoGroups) && cognitoGroups.includes("ADMINS")) {
    return { role: "admin" };
  }
  const groupId = claims["custom:groupId"];
  return typeof groupId === "string" ? { role: "group", groupId } : null;
}

export const UserDAO = {
  async getAccess(): Promise<Access> {
    try {
      // A session from before logins had roles needs one refresh to pick its role up.
      const access =
        (await readAccess(false)) ?? (await readAccess(true)) ?? VISITOR;
      if (access.role === "visitor" && isGroupSlotActive()) {
        // This group's login ran out or its password changed. The admin may
        // still be signed in.
        switchToSlot("main");
        return await this.getAccess();
      }
      return access;
    } catch (e) {
      console.warn(`Could not read the current session: ${e}`);
      return VISITOR;
    }
  },

  /** Signs in with a group's shared password, and stays signed in to any others. Throws if it is wrong. */
  async signInToGroup(groupId: string, password: string): Promise<void> {
    switchToSlot({ groupId });
    await clearSlot(); // Amplify refuses to sign in over an older login
    try {
      await signIn({ username: groupLoginEmail(groupId), password });
    } catch (e) {
      switchToSlot("main");
      throw e;
    }
  },

  /** Whether this browser has a login for a group other than this one. */
  hasOtherGroups(groupId: string): boolean {
    return (
      hasSavedAdminLogin() ||
      groupsWithSavedLogin().some((id) => id !== groupId)
    );
  },

  /** Whether this browser has a login that covers the group. The admin's covers all of them. */
  hasLoginFor(groupId: string): boolean {
    return hasSavedAdminLogin() || groupsWithSavedLogin().includes(groupId);
  },

  /**
   * Does some work with the login for another group, then goes back to this page's
   * own login. Nothing else on the page may use AWS until it finishes.
   */
  async asEditorOf<T>(groupId: string, work: () => Promise<T>): Promise<T> {
    const before = activeSlot();
    const slots: Slot[] = [];
    if (groupsWithSavedLogin().includes(groupId)) slots.push({ groupId });
    if (hasSavedAdminLogin()) slots.push("main");
    try {
      for (const slot of slots) {
        switchToSlot(slot);
        if (canEdit((await readAccess(false)) ?? VISITOR, groupId)) {
          return await work();
        }
      }
    } finally {
      switchToSlot(before);
    }
    throw new Error("Your sign-in for that group has expired");
  },

  /** Signs out of the login this page is using, and leaves the others alone. */
  signOut,
};

/** Whether this person can see a group's private recipes and change its recipes. */
export function canEdit(access: Access, groupId: string | null): boolean {
  return (
    access.role === "admin" ||
    (access.role === "group" && access.groupId === groupId)
  );
}
