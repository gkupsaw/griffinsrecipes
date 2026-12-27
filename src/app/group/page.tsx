"use client";

import { Icon } from "@iconify/react";
import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useState } from "react";
import { GroupDAO } from "../datastore/group";
import { RecipeMetaDataDAO } from "../datastore/recipe/metadata";
import {
  type Access,
  canEdit,
  UserDAO,
  VISITOR,
} from "../datastore/user/cognito";
import Footer from "../footer";
import { getGroupIdFromUrl, importHref, recipeHref } from "../routes";
import { RecipeMetaData } from "../types/recipe/metadata";
import { GroupSignIn } from "./sign_in";

const MISC_AUTHOR = "Misc";

const gray = {
  primary: "bg-gray-800",
  secondary: "bg-gray-500",
};

const listClass =
  "list-inside text-center justify-items-center gap-[4px] flex flex-col";
const inputClass = `text-sm/6 text-center justify-items-center ${gray.primary} p-2 my-1 rounded-sm`;

/** "Kupsaws" becomes "Kupsaws recipes"; "Mom's recipes" stays as it is. */
const groupTitle = (name: string) =>
  /\brecipes$/i.test(name) ? name : `${name} recipes`;

type Recipe = {
  readonly recipeName: string;
  readonly recipeMetaData: RecipeMetaData;
};

export default function GroupPage() {
  const [groupId, setGroupId] = useState<string | null>(null);
  const [groupName, setGroupName] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [publicRecipes, setPublicRecipes] = useState<Record<
    string,
    Recipe[]
  > | null>(null);
  // Stays empty for people who can't see private recipes
  const [privateRecipes, setPrivateRecipes] = useState<
    Record<string, Recipe[]>
  >({});
  const [loadFailed, setLoadFailed] = useState(false);
  const [access, setAccess] = useState<Access>(VISITOR);
  const [hasLogin, setHasLogin] = useState(false);

  const sortAuthors = (authorA: string, authorB: string) =>
    MISC_AUTHOR === authorA
      ? 1
      : MISC_AUTHOR === authorB
        ? -1
        : authorA.localeCompare(authorB);

  useEffect(() => {
    (async () => {
      const id = getGroupIdFromUrl();
      if (id === null) {
        setNotFound(true);
        return;
      }
      setGroupId(id);

      try {
        const info = await GroupDAO.getInfo(id);
        setGroupName(info.name);
        setHasLogin(info.hasLogin === true);
      } catch (e) {
        console.warn(e);
        setNotFound(true);
        return;
      }

      const currentAccess = await UserDAO.getAccess();
      setAccess(currentAccess);

      async function loadRecipes(
        isPrivate: boolean,
      ): Promise<Record<string, Recipe[]>> {
        return Object.entries(
          await RecipeMetaDataDAO.getAll(id as string, isPrivate),
        )
          .map(([recipeName, recipeMetaData]) => ({
            recipeName,
            recipeMetaData,
          }))
          .sort((a, b) => a.recipeName.localeCompare(b.recipeName))
          .reduce((acc: Record<string, Recipe[]>, recipe) => {
            const author = recipe.recipeMetaData.recipeAuthor ?? MISC_AUTHOR;
            return { ...acc, [author]: [...(acc[author] ?? []), recipe] };
          }, {});
      }

      // Load both lists before showing either, so the page never claims to be
      // empty while private recipes are still on their way.
      const loadOrWarn = (isPrivate: boolean) =>
        loadRecipes(isPrivate).catch((e) => {
          window.alert(
            `Could not load ${isPrivate ? "private" : "public"} recipes.`,
          );
          console.warn(e);
          setLoadFailed(true);
          return {};
        });
      const [publicList, privateList] = await Promise.all([
        loadOrWarn(false),
        canEdit(currentAccess, id) ? loadOrWarn(true) : {},
      ]);
      setPublicRecipes(publicList);
      setPrivateRecipes(privateList);
    })();
  }, []);

  const loading =
    groupId === null || groupName === null || publicRecipes === null;
  const editor = canEdit(access, groupId);
  const hasPublic = Object.keys(publicRecipes ?? {}).length > 0;
  const hasPrivate = Object.keys(privateRecipes).length > 0;

  if (notFound) {
    return (
      <div className="font-mono flex flex-col items-center justify-center min-h-screen p-8 gap-4 text-center">
        <h1 className="text-3xl">Group not found</h1>
        <p>Check that you have the full link, or ask Griffin for a new one.</p>
      </div>
    );
  }

  return (
    <div className="font-mono flex flex-grow flex-col items-center justify-items-center min-h-screen sm:pt-20 sm:pl-20 sm:pr-20">
      <main className="flex flex-col row-start-2 justify-items-center flex-grow">
        <div
          id="Recipes"
          className="flex flex-grow flex-col w-full gap-[24px] row-start-2 justify-items-center text-center justify-center"
        >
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
              <>
                <motion.div
                  id="Recipes title"
                  className="flex flex-row w-full items-stretch"
                  key="title"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ duration: 0.5 }}
                >
                  <h1 className="flex-grow text-3xl md:text-8xl wrap-break-word">
                    {groupTitle(groupName)}
                  </h1>
                </motion.div>
                {editor && (
                  <div className="flex flex-col w-full items-center gap-4">
                    <motion.a
                      className="text-nowrap w-fit text-xl md:text-xl text-center bg-blue-900 hover:bg-blue-700 py-2 px-4 rounded cursor-pointer"
                      href={importHref(groupId)}
                      key="uploadlink"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      transition={{ duration: 0.5, delay: 0.5 }}
                    >
                      Upload or edit recipes
                    </motion.a>
                  </div>
                )}
                {!hasPublic && !hasPrivate && !loadFailed && (
                  <motion.p
                    className="text-xl md:text-3xl"
                    key="no-recipes"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ duration: 0.5 }}
                  >
                    No recipes yet!
                  </motion.p>
                )}
                {hasPublic && (
                  <>
                    <motion.div
                      id="Public recipes title"
                      className="flex flex-row w-full items-stretch"
                      key="public-title"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      transition={{ duration: 0.5 }}
                    >
                      <p className="flex-grow text-xl md:text-3xl">Public</p>
                    </motion.div>
                    <ul className={listClass}>
                      {Object.entries(publicRecipes)
                        .sort(([a], [b]) => sortAuthors(a, b))
                        .map(([author, recipes], i) => (
                          <div key={author}>
                            <motion.div
                              id="Public author title"
                              className="flex flex-row w-full items-stretch mb-4"
                              initial={{ opacity: 0 }}
                              animate={{ opacity: 1 }}
                              transition={{ duration: 0.5, delay: i * 0.25 }}
                            >
                              <p className="flex-grow text-xl">{author}</p>
                            </motion.div>
                            {recipes.map((recipe, j) => (
                              <motion.li
                                key={recipe.recipeName}
                                className={inputClass}
                                initial={{ opacity: 0 }}
                                animate={{ opacity: 1 }}
                                transition={{
                                  duration: 0.5,
                                  delay: i * 0.25 + j * 0.25,
                                }}
                              >
                                <a
                                  className="hover:underline hover:underline-offset-4 text-center text-xl p-8"
                                  href={recipeHref(
                                    groupId,
                                    recipe.recipeName,
                                    false,
                                  )}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                >
                                  {recipe.recipeName}
                                </a>
                              </motion.li>
                            ))}
                          </div>
                        ))}
                    </ul>
                  </>
                )}
                {hasPrivate && (
                  <>
                    <motion.div
                      id="Private recipes title"
                      className="flex flex-row w-full items-stretch"
                      key="private-title"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      transition={{ duration: 0.5 }}
                    >
                      <p className="flex-grow text-xl md:text-3xl">Private</p>
                    </motion.div>
                    <ul className={listClass}>
                      {Object.entries(privateRecipes)
                        .sort(([a], [b]) => sortAuthors(a, b))
                        .map(([author, recipes], i) => (
                          <div key={author}>
                            <motion.div
                              id="Private author title"
                              className="flex flex-row w-full items-stretch mb-4"
                              initial={{ opacity: 0 }}
                              animate={{ opacity: 1 }}
                              transition={{ duration: 0.5, delay: i * 0.25 }}
                            >
                              <p className="flex-grow text-xl text-center">
                                {author}
                              </p>
                            </motion.div>
                            {recipes.map((recipe, j) => (
                              <motion.li
                                key={recipe.recipeName}
                                className={inputClass}
                                initial={{ opacity: 0 }}
                                animate={{ opacity: 1 }}
                                transition={{
                                  duration: 0.5,
                                  delay: i * 0.25 + j * 0.25,
                                }}
                              >
                                <a
                                  className="hover:underline hover:underline-offset-4 text-center text-xl p-8"
                                  href={recipeHref(
                                    groupId,
                                    recipe.recipeName,
                                    true,
                                  )}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                >
                                  {recipe.recipeName}
                                </a>
                              </motion.li>
                            ))}
                          </div>
                        ))}
                    </ul>
                  </>
                )}
                {editor && access.role === "group" && (
                  <motion.button
                    type="button"
                    className="w-fit self-center mt-8 hover:underline hover:underline-offset-4"
                    key="signout"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ duration: 0.5 }}
                    onClick={async () => {
                      await UserDAO.signOut();
                      window.location.reload();
                    }}
                  >
                    Sign out
                  </motion.button>
                )}
                {!editor && (
                  <motion.div
                    className="flex flex-col items-center gap-2 w-full px-4 mt-8"
                    key="signin"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ duration: 0.5 }}
                  >
                    <p>
                      Sign in to see this group&apos;s private recipes or add
                      your own
                    </p>
                    <GroupSignIn groupId={groupId} hasLogin={hasLogin} />
                  </motion.div>
                )}
              </>
            )}
          </AnimatePresence>
        </div>
      </main>
      <Footer hasHome={true} />
    </div>
  );
}
