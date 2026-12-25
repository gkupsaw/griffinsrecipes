import { downloadData, list } from "aws-amplify/storage";
import JSZip from "jszip";
import { RecipeMetaDataDAO } from "../datastore/recipe/metadata";
import type { TotalRecipeMetaData } from "../types/recipe/metadata";

const ALL_FOLDERS = [
  "group-index/",
  "group-info/",
  "recipe-data/",
  "recipe-metadata/",
  "private-recipe-data/",
  "private-recipe-metadata/",
];

/** Downloads every group's files as one zip. */
export async function downloadEverything(): Promise<void> {
  const listings = await Promise.all(
    ALL_FOLDERS.map((path) => list({ path, options: { listAll: true } })),
  );

  const zip = new JSZip();
  await Promise.all(
    listings
      .flatMap(({ items }) => items)
      .map(async ({ path }) => {
        const { body } = await downloadData({ path }).result;
        zip.file(path, await body.blob());
      }),
  );

  const link = document.createElement("a");
  link.href = URL.createObjectURL(await zip.generateAsync({ type: "blob" }));
  link.download = `griffinsrecipes_${Date.now()}.zip`;
  link.click();
  URL.revokeObjectURL(link.href);
}

/** Rebuilds a group's recipe lists from the recipes stored in it, which also restores deleted ones. */
export async function syncRecipeLists(groupId: string): Promise<void> {
  for (const isPrivate of [false, true]) {
    const folder = `${isPrivate ? "private-recipe-data" : "recipe-data"}/${groupId}/`;
    const { items } = await list({ path: folder, options: { listAll: true } });
    const current = await RecipeMetaDataDAO.getAll(groupId, isPrivate);

    const synced: TotalRecipeMetaData = {};
    for (const { path } of items) {
      if (!path.endsWith("/data.json")) continue;
      const recipeName = path.slice(folder.length, -"/data.json".length);
      synced[recipeName] = current[recipeName] ?? {
        isPrivate,
        recipeAuthor: null,
      };
    }

    await RecipeMetaDataDAO.putAll(groupId, synced, isPrivate);
  }
}
