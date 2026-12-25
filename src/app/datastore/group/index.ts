import type { Group, GroupInfo } from "@/app/types/group";
import { list, remove } from "aws-amplify/storage";
import { fileExists, readJson, writeJson } from "../json";
import { RecipeMetaDataDAO } from "../recipe/metadata";

const INDEX_PATH = "group-index/groups.json";
const infoPath = (groupId: string) => `group-info/${groupId}/info.json`;

/** 128 random bits: the ID is what keeps a link-only group private to people with the link. */
function createGroupId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return btoa(String.fromCharCode(...bytes))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "");
}

export const GroupDAO = {
  /** What a visitor with the link sees. Throws if there is no such group. */
  getInfo(groupId: string): Promise<GroupInfo> {
    return readJson<GroupInfo>(infoPath(groupId));
  },

  /** Admin only. */
  async getAll(): Promise<Group[]> {
    if (!(await fileExists(INDEX_PATH))) return [];
    const groups = await readJson<Group[]>(INDEX_PATH);
    return groups.sort((a, b) => a.name.localeCompare(b.name));
  },

  async create(name: string): Promise<Group> {
    const groups = await this.getAll();
    const group: Group = {
      id: createGroupId(),
      name,
      createdMilliseconds: Date.now(),
    };

    // The index goes last, so a half-created group never shows up in it.
    await RecipeMetaDataDAO.putAll(group.id, {}, false);
    await RecipeMetaDataDAO.putAll(group.id, {}, true);
    await writeJson(infoPath(group.id), { name } satisfies GroupInfo);
    await writeJson(INDEX_PATH, [...groups, group]);
    return group;
  },

  async rename(groupId: string, name: string): Promise<void> {
    const groups = await this.getAll();
    await writeJson(infoPath(groupId), { name } satisfies GroupInfo);
    await writeJson(
      INDEX_PATH,
      groups.map((group) =>
        group.id === groupId ? { ...group, name } : group,
      ),
    );
  },

  async delete(groupId: string): Promise<void> {
    const groups = await this.getAll();

    for (const folder of [
      "group-info",
      "recipe-metadata",
      "private-recipe-metadata",
      "recipe-data",
      "private-recipe-data",
    ]) {
      const { items } = await list({
        path: `${folder}/${groupId}/`,
        options: { listAll: true },
      });
      await Promise.all(items.map(({ path }) => remove({ path })));
    }

    // The index goes last, so a delete that fails partway can be retried.
    await writeJson(
      INDEX_PATH,
      groups.filter((group) => group.id !== groupId),
    );
  },
};
