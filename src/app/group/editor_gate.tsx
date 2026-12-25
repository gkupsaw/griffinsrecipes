"use client";

import { Icon } from "@iconify/react";
import { type ReactNode, useEffect, useState } from "react";
import { type Access, canEdit, UserDAO } from "../datastore/user/cognito";
import { GroupSignIn } from "./sign_in";

/** Shows its children to people who can edit the group, and the sign-in form to everyone else. */
export function EditorGate({
  groupId,
  children,
}: {
  groupId: string | null;
  children: ReactNode;
}) {
  const [access, setAccess] = useState<Access | null>(null);

  useEffect(() => {
    UserDAO.getAccess().then(setAccess);
  }, []);

  if (groupId === null || access === null) {
    return (
      <Icon icon="eos-icons:bubble-loading" style={{ fontSize: "128px" }} />
    );
  }
  if (canEdit(access, groupId)) return children;
  return (
    <div className="font-mono flex flex-col items-center gap-4 text-center w-full">
      <p>Sign in to this group to add or edit its recipes.</p>
      <GroupSignIn groupId={groupId} />
    </div>
  );
}
