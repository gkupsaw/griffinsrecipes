import type { RecipeData } from "@/app/types/recipe/data";
import { remove } from "aws-amplify/storage";
import { fileExists, readJson, writeJson } from "../json";

export const RecipeDataDAO = {
  getDataPath(groupId: string, recipeName: string, isPrivate: boolean): string {
    return `${isPrivate ? "private-recipe-data" : "recipe-data"}/${groupId}/${recipeName}/data.json`;
  },

  async get(
    groupId: string,
    recipeName: string,
    isPrivate: boolean,
  ): Promise<RecipeData> {
    try {
      return await readJson<RecipeData>(
        this.getDataPath(groupId, recipeName, isPrivate),
      );
    } catch (e) {
      throw new Error(`Could not retrieve recipe ${recipeName}: ${e}`);
    }
  },

  /** Admin only. */
  exists(
    groupId: string,
    recipeName: string,
    isPrivate: boolean,
  ): Promise<boolean> {
    return fileExists(this.getDataPath(groupId, recipeName, isPrivate));
  },

  put(
    groupId: string,
    recipeData: RecipeData,
    isPrivate: boolean,
  ): Promise<void> {
    return writeJson(
      this.getDataPath(groupId, recipeData.recipeName, isPrivate),
      recipeData,
    );
  },

  async delete(
    groupId: string,
    recipeName: string,
    isPrivate: boolean,
  ): Promise<void> {
    await remove({ path: this.getDataPath(groupId, recipeName, isPrivate) });
  },
};
