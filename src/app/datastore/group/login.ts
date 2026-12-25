import { Sha256 } from "@aws-crypto/sha256-js";
import { SignatureV4 } from "@smithy/signature-v4";
import { Amplify } from "aws-amplify";
import { fetchAuthSession } from "aws-amplify/auth";
import { fileExists, readJson, writeJson } from "../json";
import { groupLoginEmail } from "../user/cognito";

/** Group ID to Cognito username, for the groups that have a login. */
export type Logins = Record<string, string>;

const LOGINS_PATH = "group-index/logins.json";

/**
 * Calls Cognito as the signed-in admin. The full Cognito client is large and only
 * these few calls are needed, so this signs the requests itself.
 */
async function cognito<T>(
  action: string,
  input: Record<string, unknown>,
): Promise<T> {
  const userPoolId = Amplify.getConfig().Auth?.Cognito?.userPoolId;
  const { credentials } = await fetchAuthSession();
  if (!userPoolId || !credentials) {
    throw new Error("Sign in as the admin first");
  }

  const region = userPoolId.split("_")[0];
  const hostname = `cognito-idp.${region}.amazonaws.com`;
  const body = JSON.stringify({ UserPoolId: userPoolId, ...input });

  const signed = await new SignatureV4({
    credentials,
    region,
    service: "cognito-idp",
    sha256: Sha256,
  }).sign({
    method: "POST",
    protocol: "https:",
    hostname,
    path: "/",
    headers: {
      host: hostname,
      "content-type": "application/x-amz-json-1.1",
      "x-amz-target": `AWSCognitoIdentityProviderService.${action}`,
    },
    body,
  });
  const { host: _, ...headers } = signed.headers; // the browser sets this one

  const response = await fetch(`https://${hostname}/`, {
    method: "POST",
    headers,
    body,
  });
  const result = (await response.json().catch(() => ({}))) as {
    message?: string;
    __type?: string;
  };
  if (!response.ok) {
    const error = new Error(result.message ?? `${action} failed`);
    error.name = (result.__type ?? "").split("#").at(-1) || "Error";
    throw error;
  }
  return result as T;
}

/** Creates the login, or finds it if an earlier attempt stopped after creating it. */
async function createLogin(groupId: string): Promise<string> {
  const email = groupLoginEmail(groupId);
  try {
    const { User } = await cognito<{ User: { Username: string } }>(
      "AdminCreateUser",
      {
        Username: email,
        MessageAction: "SUPPRESS", // the address isn't real, so send nothing
        UserAttributes: [
          { Name: "email", Value: email },
          { Name: "email_verified", Value: "true" },
          { Name: "custom:groupId", Value: groupId },
        ],
      },
    );
    return User.Username;
  } catch (e) {
    if (!(e instanceof Error) || e.name !== "UsernameExistsException") throw e;
    const { Username } = await cognito<{ Username: string }>("AdminGetUser", {
      Username: email,
    });
    return Username;
  }
}

/** Admin only. */
export const GroupLoginDAO = {
  async getAll(): Promise<Logins> {
    return (await fileExists(LOGINS_PATH)) ? readJson(LOGINS_PATH) : {};
  },

  async setPassword(groupId: string, password: string): Promise<void> {
    const logins = await this.getAll();
    const username = logins[groupId] ?? (await createLogin(groupId));
    await cognito("AdminSetUserPassword", {
      Username: username,
      Password: password,
      Permanent: true,
    });
    // Anyone signed in with the old password has to use the new one.
    await cognito("AdminUserGlobalSignOut", { Username: username });
    if (!logins[groupId]) {
      await writeJson(LOGINS_PATH, { ...logins, [groupId]: username });
    }
  },

  async remove(groupId: string): Promise<void> {
    const { [groupId]: username, ...rest } = await this.getAll();
    if (!username) return;
    try {
      await cognito("AdminDeleteUser", { Username: username });
    } catch (e) {
      // Already gone, for example if an earlier attempt stopped here
      if (!(e instanceof Error) || e.name !== "UserNotFoundException") throw e;
    }
    await writeJson(LOGINS_PATH, rest);
  },
};
