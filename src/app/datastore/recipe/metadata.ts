import type {
  RecipeMetaData,
  TotalRecipeMetaData,
} from "@/app/types/recipe/metadata";
import { readJson, writeJson } from "../json";

export const RecipeMetaDataDAO = {
  getMetaDataPath(groupId: string, isPrivate: boolean): string {
    return `${isPrivate ? "private-recipe-metadata" : "recipe-metadata"}/${groupId}/metadata.json`;
  },

  async get(
    groupId: string,
    recipeName: string,
    isPrivate: boolean,
  ): Promise<RecipeMetaData> {
    const recipeMetaData = (await this.getAll(groupId, isPrivate))[recipeName];
    if (!recipeMetaData) {
      throw new Error("Could not retrieve recipe metadata");
    }
    return recipeMetaData;
  },

  getAll(groupId: string, isPrivate: boolean): Promise<TotalRecipeMetaData> {
    return readJson<TotalRecipeMetaData>(
      this.getMetaDataPath(groupId, isPrivate),
    );
  },

  putAll(
    groupId: string,
    totalMetaData: TotalRecipeMetaData,
    isPrivate: boolean,
  ): Promise<void> {
    return writeJson(this.getMetaDataPath(groupId, isPrivate), totalMetaData);
  },

  async add(
    groupId: string,
    recipeMetaData: RecipeMetaData,
    recipeName: string,
    isPrivate: boolean,
  ): Promise<void> {
    const existing = await this.getAll(groupId, isPrivate);
    await this.putAll(
      groupId,
      { ...existing, [recipeName]: recipeMetaData },
      isPrivate,
    );
  },

  async remove(
    groupId: string,
    recipeName: string,
    isPrivate: boolean,
  ): Promise<void> {
    const { [recipeName]: _, ...rest } = await this.getAll(groupId, isPrivate);
    await this.putAll(groupId, rest, isPrivate);
  },
};
