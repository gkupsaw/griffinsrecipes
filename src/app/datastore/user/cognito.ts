import { fetchAuthSession, signIn, signOut } from "aws-amplify/auth";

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
      return (await readAccess(false)) ?? (await readAccess(true)) ?? VISITOR;
    } catch (e) {
      console.warn(`Could not read the current session: ${e}`);
      return VISITOR;
    }
  },

  /** Signs in with a group's shared password. Throws if it is wrong. */
  async signInToGroup(groupId: string, password: string): Promise<void> {
    await signOut(); // Amplify refuses to switch between logins
    await signIn({ username: groupLoginEmail(groupId), password });
  },

  signOut,
};

/** Whether this person can see a group's private recipes and change its recipes. */
export function canEdit(access: Access, groupId: string | null): boolean {
  return (
    access.role === "admin" ||
    (access.role === "group" && access.groupId === groupId)
  );
}
