"use client";

import { useEffect, useState } from "react";
import { GroupDAO } from "./datastore/group";
import { UserDAO } from "./datastore/user/cognito";
import Footer from "./footer";
import { adminHref, groupHref, signinHref } from "./routes";
import type { Group } from "./types/group";

type View =
  | { state: "loading" | "visitor" | "error" }
  | { state: "admin"; groups: Group[] };

const linkClass =
  "bg-blue-900 hover:bg-blue-700 py-2 px-4 rounded text-center text-xl";

export default function HomePage() {
  const [view, setView] = useState<View>({ state: "loading" });

  useEffect(() => {
    (async () => {
      if (!UserDAO.isAuthenticated(await UserDAO.getCurrentUser())) {
        setView({ state: "visitor" });
        return;
      }
      try {
        setView({ state: "admin", groups: await GroupDAO.getAll() });
      } catch (e) {
        console.warn(e);
        setView({ state: "error" });
      }
    })();
  }, []);

  return (
    <div className="font-mono flex flex-col items-center min-h-screen p-8 sm:pt-20">
      <main className="flex flex-col flex-grow items-center justify-center gap-6 text-center w-full max-w-xl">
        <h1 className="text-3xl md:text-8xl">Recipes</h1>
        {view.state === "loading" && <p>Loading...</p>}
        {view.state === "error" && (
          <p>Could not load your groups. Refresh to try again.</p>
        )}
        {view.state === "visitor" && (
          <>
            <p>
              Recipes here are shared by group. Open the link you were sent to
              see yours.
            </p>
            <a
              className="hover:underline hover:underline-offset-4"
              href={signinHref()}
            >
              Admin sign in
            </a>
          </>
        )}
        {view.state === "admin" && (
          <>
            {view.groups.length === 0 && <p>You have no groups yet.</p>}
            <ul className="flex flex-col gap-2 w-full">
              {view.groups.map((group) => (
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
            <a className={linkClass} href={adminHref()}>
              {view.groups.length === 0
                ? "Create your first group"
                : "Create or manage groups"}
            </a>
          </>
        )}
      </main>
      <Footer />
    </div>
  );
}
