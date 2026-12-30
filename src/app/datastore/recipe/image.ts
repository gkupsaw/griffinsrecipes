import {
  copy,
  downloadData,
  getUrl,
  remove,
  uploadData,
} from "aws-amplify/storage";
import { fileExists } from "../json";

export const RecipeImageDAO = {
  getImagePath(
    groupId: string,
    recipeName: string,
    isPrivate: boolean,
  ): string {
    return `${isPrivate ? "private-recipe-data" : "recipe-data"}/${groupId}/${recipeName}/image.png`;
  },

  async getUrl(
    groupId: string,
    recipeName: string,
    isPrivate: boolean,
  ): Promise<string> {
    try {
      const { url } = await getUrl({
        path: this.getImagePath(groupId, recipeName, isPrivate),
        options: { validateObjectExistence: true },
      });
      return url.href;
    } catch (e) {
      throw new Error(
        `Could not retrieve image for recipe ${recipeName}: ${e}`,
      );
    }
  },

  async download(
    groupId: string,
    recipeName: string,
    isPrivate: boolean,
  ): Promise<Blob> {
    const { body } = await downloadData({
      path: this.getImagePath(groupId, recipeName, isPrivate),
    }).result;
    return body.blob();
  },

  /** For the admin and the group's own login, because visitors cannot list. */
  exists(
    groupId: string,
    recipeName: string,
    isPrivate: boolean,
  ): Promise<boolean> {
    return fileExists(this.getImagePath(groupId, recipeName, isPrivate));
  },

  async put(
    groupId: string,
    recipeImage: Blob,
    recipeName: string,
    isPrivate: boolean,
  ): Promise<void> {
    await uploadData({
      path: this.getImagePath(groupId, recipeName, isPrivate),
      data: recipeImage,
    }).result;
  },

  /** Admin only. Carries the photo over when a recipe switches between public and private. */
  async copyFromOtherVisibility(
    groupId: string,
    recipeName: string,
    isPrivate: boolean,
  ): Promise<void> {
    const source = this.getImagePath(groupId, recipeName, !isPrivate);
    if (!(await fileExists(source))) return;
    await copy({
      source: { path: source },
      destination: { path: this.getImagePath(groupId, recipeName, isPrivate) },
    });
  },

  async delete(
    groupId: string,
    recipeName: string,
    isPrivate: boolean,
  ): Promise<void> {
    await remove({ path: this.getImagePath(groupId, recipeName, isPrivate) });
  },
};
