import type { Group, GroupInfo } from "@/app/types/group";
import { list, remove } from "aws-amplify/storage";
import { fileExists, readJson, writeJson } from "../json";
import { RecipeMetaDataDAO } from "../recipe/metadata";
import { GroupLoginDAO } from "./login";

// Readable by visitors, so the home page can list every group.
const INDEX_PATH = "group-info/groups.json";
// Where the list lived while groups were link-only. Copied over on first use.
const OLD_INDEX_PATH = "group-index/groups.json";

const byName = (groups: Group[]) =>
  groups.sort((a, b) => a.name.localeCompare(b.name));
const infoPath = (groupId: string) => `group-info/${groupId}/info.json`;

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

  /** Every group, for visitors. Throws if the list cannot be read. */
  async getAllAsVisitor(): Promise<Group[]> {
    return byName(await readJson<Group[]>(INDEX_PATH));
  },

  /** Every group. Admin only, because it creates the list if it is missing. */
  async getAll(): Promise<Group[]> {
    if (!(await fileExists(INDEX_PATH))) {
      const groups = (await fileExists(OLD_INDEX_PATH))
        ? await readJson<Group[]>(OLD_INDEX_PATH)
        : [];
      await writeJson(INDEX_PATH, groups);
    }
    return byName(await readJson<Group[]>(INDEX_PATH));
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

  async updateInfo(
    groupId: string,
    changes: Partial<GroupInfo>,
  ): Promise<void> {
    const info = await this.getInfo(groupId);
    await writeJson(infoPath(groupId), { ...info, ...changes });
  },

  async setPassword(groupId: string, password: string): Promise<void> {
    await GroupLoginDAO.setPassword(groupId, password);
    await this.updateInfo(groupId, { hasLogin: true });
  },

  async removeLogin(groupId: string): Promise<void> {
    await GroupLoginDAO.remove(groupId);
    await this.updateInfo(groupId, { hasLogin: false });
  },

  async rename(groupId: string, name: string): Promise<void> {
    const groups = await this.getAll();
    await this.updateInfo(groupId, { name });
    await writeJson(
      INDEX_PATH,
      groups.map((group) =>
        group.id === groupId ? { ...group, name } : group,
      ),
    );
  },

  async delete(groupId: string): Promise<void> {
    const groups = await this.getAll();
    await GroupLoginDAO.remove(groupId);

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
