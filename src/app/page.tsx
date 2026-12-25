"use client";

import { Icon } from "@iconify/react";
import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useState } from "react";
import { GroupDAO } from "./datastore/group";
import { UserDAO } from "./datastore/user/cognito";
import Footer from "./footer";
import { adminHref, groupHref } from "./routes";
import type { Group } from "./types/group";

const linkClass =
  "bg-blue-900 hover:bg-blue-700 py-2 px-4 rounded text-center text-xl";

export default function HomePage() {
  const [groups, setGroups] = useState<Group[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [authenticated, setAuthenticated] = useState(false);
  const [redirected, setRedirected] = useState(false);

  // The original griffins-recipes site sends every visitor here with ?from=old
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("from") === "old") {
      setRedirected(true);
      // Drop it from the address, so it isn't bookmarked or shared
      window.history.replaceState(null, "", window.location.pathname);
    }
  }, []);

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

  const loading = groups === null && !failed;

  return (
    <div className="font-mono flex flex-col items-center min-h-screen p-8 sm:pt-20">
      <main className="flex flex-col flex-grow items-center justify-center text-center w-full max-w-xl">
        <AnimatePresence mode="wait">
          {loading ? (
            <motion.div
              key="loading"
              initial={{ opacity: 1 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.5 }}
            >
              <Icon
                icon="eos-icons:bubble-loading"
                style={{ fontSize: "128px" }}
              />
            </motion.div>
          ) : (
            <motion.div
              key="content"
              className="flex flex-col items-center gap-6 w-full"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.5 }}
            >
              {redirected && (
                <div
                  className="bg-blue-100 border border-blue-400 text-black px-12 py-3 rounded relative w-full"
                  role="status"
                >
                  <p>You were redirected from the old site.</p>
                  <button
                    type="button"
                    aria-label="Close"
                    className="absolute top-0 bottom-0 right-0 px-4 py-3"
                    onClick={() => setRedirected(false)}
                  >
                    <svg
                      className="fill-current h-6 w-6 text-blue-500"
                      aria-hidden="true"
                      xmlns="http://www.w3.org/2000/svg"
                      viewBox="0 0 20 20"
                    >
                      <path d="M14.348 14.849a1.2 1.2 0 0 1-1.697 0L10 11.819l-2.651 3.029a1.2 1.2 0 1 1-1.697-1.697l2.758-3.15-2.759-3.152a1.2 1.2 0 1 1 1.697-1.697L10 8.183l2.651-3.031a1.2 1.2 0 1 1 1.697 1.697l-2.758 3.152 2.758 3.15a1.2 1.2 0 0 1 0 1.698z" />
                    </svg>
                  </button>
                </div>
              )}
              <h1 className="text-3xl md:text-8xl">Groups</h1>
              {failed && (
                <p>Could not load the groups. Refresh to try again.</p>
              )}
              {groups?.length === 0 && <p>There are no groups yet.</p>}
              {groups !== null && groups.length > 0 && (
                <ul className="flex flex-col gap-2 w-full">
                  {groups.map((group, i) => (
                    <motion.li
                      key={group.id}
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      transition={{ duration: 0.5, delay: i * 0.25 }}
                    >
                      <a
                        className="block bg-gray-800 hover:underline hover:underline-offset-4 p-4 rounded-sm text-xl wrap-break-word"
                        href={groupHref(group.id)}
                      >
                        {group.name}
                      </a>
                    </motion.li>
                  ))}
                </ul>
              )}
              {authenticated && (
                <a className={linkClass} href={adminHref()}>
                  Create or manage groups
                </a>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </main>
      <Footer />
    </div>
  );
}
