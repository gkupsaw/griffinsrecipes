"use client";

import { Icon } from "@iconify/react";
import { motion } from "framer-motion";
import { useEffect, useState } from "react";
import { GroupDAO } from "../datastore/group";
import { copyRecipeToGroup, type RecipeToCopy } from "../datastore/recipe/copy";
import { UserDAO } from "../datastore/user/cognito";
import { recipeHref } from "../routes";
import type { Group } from "../types/group";

const fadeIn = {
  initial: { opacity: 0 },
  animate: { opacity: 1 },
  exit: { opacity: 0 },
};

const Spinner = () => (
  <Icon icon="eos-icons:bubble-loading" style={{ fontSize: "24px" }} />
);

/** Offers every other group this browser is signed in to. Shows nothing if there are none. */
export function CopyToGroup(recipe: RecipeToCopy) {
  const { groupId, isPrivate } = recipe;
  const { recipeName } = recipe.recipeData;

  const [available, setAvailable] = useState(false);
  const [open, setOpen] = useState(false);
  const [groups, setGroups] = useState<Group[] | null>(null);
  const [copyingTo, setCopyingTo] = useState<string | null>(null);
  const [copiedTo, setCopiedTo] = useState<string[]>([]);

  useEffect(() => setAvailable(UserDAO.hasOtherGroups(groupId)), [groupId]);

  async function toggle() {
    setOpen(!open);
    if (open || groups !== null) return;
    try {
      const all = await GroupDAO.getAllAsVisitor();
      setGroups(
        all.filter(({ id }) => id !== groupId && UserDAO.hasLoginFor(id)),
      );
    } catch (e) {
      console.warn(e);
      window.alert("Could not load your groups. Please try again.");
      setOpen(false);
    }
  }

  async function copyTo({ id, name }: Group) {
    setCopyingTo(id);
    try {
      const copied = await copyRecipeToGroup(recipe, id, () =>
        window.confirm(
          `${name} already has a recipe called "${recipeName}". Replace it?`,
        ),
      );
      if (copied) setCopiedTo((ids) => [...ids, id]);
    } catch (e) {
      console.warn(e);
      window.alert(
        `Could not copy to ${name}: ${e instanceof Error ? e.message : e}`,
      );
    }
    setCopyingTo(null);
  }

  if (!available) return null;

  return (
    <motion.div
      className="flex flex-col w-full items-center gap-2"
      {...fadeIn}
      transition={{ duration: 0.5, delay: 2 }}
    >
      <button
        type="button"
        className="hover:underline hover:underline-offset-4 cursor-pointer"
        aria-expanded={open}
        disabled={copyingTo !== null}
        onClick={toggle}
      >
        Copy to another group
      </button>
      {open && groups === null && <Spinner />}
      {open && groups !== null && (
        <motion.ul
          className="flex flex-col w-full max-w-xs gap-2 pb-4"
          {...fadeIn}
          transition={{ duration: 0.5 }}
        >
          {groups.length === 0 && (
            <li className="text-center">
              You&apos;re not signed in to any other groups
            </li>
          )}
          {groups.map((group) => (
            <li key={group.id}>
              {copiedTo.includes(group.id) ? (
                <a
                  className="block w-full text-center py-2 px-4 underline underline-offset-4"
                  href={recipeHref(group.id, recipeName, isPrivate)}
                >
                  Copied! See it in {group.name}
                </a>
              ) : (
                <button
                  type="button"
                  className="flex w-full justify-center bg-blue-900 hover:bg-blue-700 disabled:opacity-50 py-2 px-4 rounded cursor-pointer"
                  disabled={copyingTo !== null}
                  onClick={() => copyTo(group)}
                >
                  {copyingTo === group.id ? <Spinner /> : group.name}
                </button>
              )}
            </li>
          ))}
        </motion.ul>
      )}
    </motion.div>
  );
}
