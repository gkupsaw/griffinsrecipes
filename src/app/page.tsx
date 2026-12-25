"use client";

import { Icon } from "@iconify/react";
import { useEffect, useState } from "react";
import { GroupDAO } from "./datastore/group";
import { UserDAO } from "./datastore/user/cognito";
import Footer from "./footer";
import { adminHref, groupHref, signinHref } from "./routes";
import type { Group } from "./types/group";

const linkClass =
  "bg-blue-900 hover:bg-blue-700 py-2 px-4 rounded text-center text-xl";

export default function HomePage() {
  const [groups, setGroups] = useState<Group[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [authenticated, setAuthenticated] = useState(false);

  useEffect(() => {
    (async () => {
      const isAdmin = UserDAO.isAuthenticated(await UserDAO.getCurrentUser());
      setAuthenticated(isAdmin);
      try {
        setGroups(
          await (isAdmin ? GroupDAO.getAll() : GroupDAO.getAllAsVisitor()),
        );
      } catch (e) {
        console.warn(e);
        setFailed(true);
      }
    })();
  }, []);

  return (
    <div className="font-mono flex flex-col items-center min-h-screen p-8 sm:pt-20">
      <main className="flex flex-col flex-grow items-center justify-center gap-6 text-center w-full max-w-xl">
        <h1 className="text-3xl md:text-8xl">Recipes</h1>
        {groups === null &&
          (failed ? (
            <p>Could not load the groups. Refresh to try again.</p>
          ) : (
            <Icon
              icon="eos-icons:bubble-loading"
              style={{ fontSize: "128px" }}
            />
          ))}
        {groups?.length === 0 && <p>There are no groups yet.</p>}
        {groups !== null && groups.length > 0 && (
          <ul className="flex flex-col gap-2 w-full">
            {groups.map((group) => (
              <li key={group.id}>
                <a
                  className="block bg-gray-800 hover:underline hover:underline-offset-4 p-4 rounded-sm text-xl wrap-break-word"
                  href={groupHref(group.id)}
                >
                  {group.name}
                </a>
              </li>
            ))}
          </ul>
        )}
        {authenticated ? (
          <a className={linkClass} href={adminHref()}>
            Create or manage groups
          </a>
        ) : (
          <a
            className="hover:underline hover:underline-offset-4"
            href={signinHref()}
          >
            Admin sign in
          </a>
        )}
      </main>
      <Footer />
    </div>
  );
}
