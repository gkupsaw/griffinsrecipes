"use client";

import { Authenticator } from "@aws-amplify/ui-react";
import "@aws-amplify/ui-react/styles.css";
import { Icon } from "@iconify/react";
import { AnimatePresence, motion } from "framer-motion";
import { type ReactNode, useCallback, useEffect, useState } from "react";
import { GroupDAO } from "../datastore/group";
import { GroupLoginDAO, type Logins } from "../datastore/group/login";
import { UserDAO } from "../datastore/user/cognito";
import Footer from "../footer";
import { groupHref } from "../routes";
import type { Group } from "../types/group";
import { downloadEverything, syncRecipeLists } from "./actions";
import { isValidPassword, suggestPassword } from "./password";

const buttonClass =
  "font-bold py-2 px-4 rounded text-sm cursor-pointer disabled:opacity-50 disabled:cursor-default";
const blue = `${buttonClass} bg-blue-900 hover:bg-blue-700`;
const yellow = `${buttonClass} bg-yellow-800 hover:bg-yellow-600`;
const red = `${buttonClass} bg-red-900 hover:bg-red-700`;

export default function AdminPage() {
  return (
    <div className="font-sans flex flex-col items-center min-h-screen p-8 pb-20 gap-8 sm:p-20 md:px-[20%]">
      <Authenticator hideSignUp>
        {({ signOut }) => (
          <AdminGate signOut={signOut}>
            <AdminPanel signOut={signOut} />
          </AdminGate>
        )}
      </Authenticator>
      <Footer hasHome={true} />
    </div>
  );
}

/** The sign-in form above accepts any login, so check that this one is the admin. */
function AdminGate({
  signOut,
  children,
}: {
  signOut?: () => void;
  children: ReactNode;
}) {
  const [isAdmin, setIsAdmin] = useState<boolean | null>(null);

  useEffect(() => {
    UserDAO.getAccess().then(({ role }) => setIsAdmin(role === "admin"));
  }, []);

  if (isAdmin === null) {
    return (
      <Icon icon="eos-icons:bubble-loading" style={{ fontSize: "128px" }} />
    );
  }
  if (isAdmin) return children;
  return (
    <div className="font-mono flex flex-col items-center gap-4 text-center">
      <p>This page is only for the admin.</p>
      <button type="button" className={blue} onClick={() => signOut?.()}>
        Sign out and use the admin login
      </button>
    </div>
  );
}

function AdminPanel({ signOut }: { signOut?: () => void }) {
  const [groups, setGroups] = useState<Group[] | null>(null);
  const [logins, setLogins] = useState<Logins>({});
  const [newName, setNewName] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  const refresh = useCallback(async () => {
    setLogins(await GroupLoginDAO.getAll());
    setGroups(await GroupDAO.getAll());
  }, []);

  useEffect(() => {
    refresh().catch((e) => setMessage(`Could not load your groups: ${e}`));
  }, [refresh]);

  /** Runs one action at a time, then reloads the group list. */
  async function run(action: () => Promise<unknown>, done: string) {
    setBusy(true);
    setMessage("Working...");
    try {
      await action();
      await refresh();
      setMessage(done);
    } catch (e) {
      console.warn(e);
      setMessage(`Something went wrong: ${e}`);
    } finally {
      setBusy(false);
    }
  }

  async function copyLink(group: Group) {
    const url = new URL(groupHref(group.id), window.location.href).toString();
    try {
      await navigator.clipboard.writeText(url);
      setMessage(`Copied the link to "${group.name}".`);
    } catch {
      window.prompt("Copy this link:", url);
    }
  }

  function rename(group: Group) {
    const name = window.prompt("New group name", group.name)?.trim();
    if (name && name !== group.name) {
      run(() => GroupDAO.rename(group.id, name), `Renamed to "${name}".`);
    }
  }

  function setPassword(group: Group) {
    const rules =
      "at least 8 characters, with a capital letter, a lowercase letter, a number and a symbol";
    const password = window
      .prompt(
        `Password for "${group.name}". Use this one or type your own (${rules}).${logins[group.id] ? " The old password will stop working." : ""}`,
        suggestPassword(),
      )
      ?.trim();
    if (!password) return;
    if (!isValidPassword(password)) {
      setMessage(`Nothing changed. The password needs ${rules}.`);
      return;
    }
    run(
      () => GroupDAO.setPassword(group.id, password),
      `The password for "${group.name}" is ${password} - save it now, because it can't be shown again.`,
    );
  }

  function removeLogin(group: Group) {
    if (
      window.confirm(
        `Remove the sign-in for "${group.name}"? Its recipes stay, but only you will be able to edit them or see the private ones.`,
      )
    ) {
      run(
        () => GroupDAO.removeLogin(group.id),
        `Removed the sign-in for "${group.name}".`,
      );
    }
  }

  function sync(group: Group) {
    if (
      window.confirm(
        `Rebuild the recipe list for "${group.name}"? Use this if a recipe is missing from the list. It also brings back every recipe you deleted from this group.`,
      )
    ) {
      run(() => syncRecipeLists(group.id), `Synced "${group.name}".`);
    }
  }

  function remove(group: Group) {
    const typed = window.prompt(
      `This deletes "${group.name}" and all of its recipes, and its link will stop working. Type the group name to confirm.`,
    );
    if (typed === null) return;
    if (typed.trim() !== group.name) {
      setMessage("The name didn't match, so nothing was deleted.");
      return;
    }
    run(() => GroupDAO.delete(group.id), `Deleted "${group.name}".`);
  }

  const loading = groups === null && !message;

  return (
    <AnimatePresence mode="wait">
      {loading ? (
        <motion.div
          key="loading"
          className="flex justify-center"
          initial={{ opacity: 1 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.5 }}
        >
          <Icon icon="eos-icons:bubble-loading" style={{ fontSize: "128px" }} />
        </motion.div>
      ) : (
        <motion.main
          key="content"
          className="font-mono flex flex-col gap-8 w-full max-w-full"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.5 }}
        >
          <h1 className="text-center md:text-5xl text-3xl">Groups</h1>

          <form
            className="flex flex-col sm:flex-row gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              const name = newName.trim();
              if (!name || busy) return;
              run(async () => {
                await GroupDAO.create(name);
                setNewName("");
              }, `Created "${name}". Copy its link to share it.`);
            }}
          >
            <input
              aria-label="New group name"
              className="bg-gray-800 p-2 rounded-sm flex-grow"
              placeholder="New group name"
              maxLength={80}
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
            />
            <button
              type="submit"
              className={blue}
              disabled={busy || groups === null || !newName.trim()}
            >
              Create group
            </button>
          </form>

          <p role="status" className="text-center text-sm min-h-5">
            {message}
          </p>

          {groups?.length === 0 && (
            <p className="text-center">No groups yet. Create one above.</p>
          )}
          <ul className="flex flex-col gap-4">
            {groups?.map((group) => (
              <li
                key={group.id}
                className="bg-gray-800 rounded-sm p-4 flex flex-col gap-3"
              >
                <a
                  className="text-xl hover:underline hover:underline-offset-4 wrap-break-word"
                  href={groupHref(group.id)}
                >
                  {group.name}
                </a>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    className={blue}
                    disabled={busy}
                    onClick={() => copyLink(group)}
                  >
                    Copy link
                  </button>
                  <button
                    type="button"
                    className={yellow}
                    disabled={busy}
                    onClick={() => rename(group)}
                  >
                    Rename
                  </button>
                  <button
                    type="button"
                    className={yellow}
                    disabled={busy}
                    onClick={() => setPassword(group)}
                  >
                    {logins[group.id] ? "Change password" : "Set password"}
                  </button>
                  {logins[group.id] && (
                    <button
                      type="button"
                      className={red}
                      disabled={busy}
                      onClick={() => removeLogin(group)}
                    >
                      Remove sign-in
                    </button>
                  )}
                  <button
                    type="button"
                    className={yellow}
                    disabled={busy}
                    onClick={() => sync(group)}
                  >
                    Sync recipe list
                  </button>
                  <button
                    type="button"
                    className={red}
                    disabled={busy}
                    onClick={() => remove(group)}
                  >
                    Delete
                  </button>
                </div>
              </li>
            ))}
          </ul>

          <hr />
          <div className="flex flex-wrap gap-2 justify-center">
            <button
              type="button"
              className={yellow}
              disabled={busy}
              onClick={() => {
                if (
                  window.confirm("Download ALL groups? This may take a while.")
                ) {
                  run(downloadEverything, "Download ready.");
                }
              }}
            >
              Download all
            </button>
            <button type="button" className={red} onClick={() => signOut?.()}>
              Sign out
            </button>
          </div>
        </motion.main>
      )}
    </AnimatePresence>
  );
}
