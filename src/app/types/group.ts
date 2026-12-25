export type Group = {
  readonly id: string;
  readonly name: string;
  readonly createdMilliseconds: number;
};

/** The part of a group that visitors with the link can read. */
export type GroupInfo = Pick<Group, "name">;
