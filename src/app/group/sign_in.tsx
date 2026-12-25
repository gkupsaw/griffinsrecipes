"use client";

import { useState } from "react";
import { UserDAO } from "../datastore/user/cognito";

/** Asks for a group's shared password, then reloads the page as that group. */
export function GroupSignIn({
  groupId,
  hasLogin = true,
}: {
  groupId: string;
  /** Pass false when the admin hasn't set a password yet, to say so. */
  hasLogin?: boolean;
}) {
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit() {
    if (!hasLogin) {
      setError(
        "This group doesn't have a password yet. Ask Griffin to set one.",
      );
      return;
    }
    setBusy(true);
    setError("");
    try {
      await UserDAO.signInToGroup(groupId, password);
      window.location.reload();
    } catch (e) {
      console.warn(e);
      const name = e instanceof Error ? e.name : "";
      setError(
        name === "NotAuthorizedException" || name === "UserNotFoundException"
          ? "That password didn't work. Check it and try again."
          : "Could not sign in. Try again in a minute.",
      );
      setBusy(false);
    }
  }

  return (
    <form
      className="font-mono flex flex-col items-center gap-2 w-full max-w-sm self-center"
      onSubmit={(e) => {
        e.preventDefault();
        if (password && !busy) submit();
      }}
    >
      <div className="flex flex-row gap-2 w-full">
        <input
          type="password"
          aria-label="Group password"
          placeholder="Group password"
          autoComplete="current-password"
          className="bg-gray-800 p-2 rounded-sm flex-grow min-w-0"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        <button
          type="submit"
          disabled={busy || !password}
          className="bg-blue-900 hover:bg-blue-700 font-bold py-2 px-4 rounded text-sm disabled:opacity-50"
        >
          Sign in
        </button>
      </div>
      {error && (
        <p role="alert" className="text-sm">
          {error}
        </p>
      )}
    </form>
  );
}
