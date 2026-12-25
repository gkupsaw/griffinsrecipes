export type Group = {
  readonly id: string;
  readonly name: string;
  readonly createdMilliseconds: number;
};

/** The part of a group that visitors can read. */
export type GroupInfo = Pick<Group, "name"> & {
  /** Whether the group has its own password. */
  readonly hasLogin?: boolean;
};
