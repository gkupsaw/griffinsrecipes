import type { RecipeData } from "@/app/types/recipe/data";
import type { RecipeMetaData } from "@/app/types/recipe/metadata";
import { UserDAO } from "../user/cognito";
import { RecipeDataDAO } from "./data";
import { RecipeImageDAO } from "./image";
import { RecipeMetaDataDAO } from "./metadata";

export type RecipeToCopy = {
  readonly groupId: string;
  readonly recipeData: RecipeData;
  readonly recipeMetaData: RecipeMetaData;
  readonly hasImage: boolean;
  readonly isPrivate: boolean;
};

/**
 * Copies a recipe and its photo to another group, where it stays public or
 * private as it was. Returns false if the group already has a recipe with that
 * name and `confirmReplace` says to keep it.
 */
export async function copyRecipeToGroup(
  { groupId, recipeData, recipeMetaData, hasImage, isPrivate }: RecipeToCopy,
  toGroupId: string,
  confirmReplace: () => boolean,
): Promise<boolean> {
  const { recipeName } = recipeData;

  // The other group's login may not be able to read this one, so get the photo first.
  const image = hasImage
    ? await RecipeImageDAO.download(groupId, recipeName, isPrivate)
    : null;

  return UserDAO.asEditorOf(toGroupId, async () => {
    const isListed = async (inPrivate: boolean) =>
      Object.hasOwn(
        await RecipeMetaDataDAO.getAll(toGroupId, inPrivate),
        recipeName,
      );
    const [sameList, otherList] = await Promise.all([
      isListed(isPrivate),
      isListed(!isPrivate),
    ]);
    if ((sameList || otherList) && !confirmReplace()) return false;

    await RecipeDataDAO.put(toGroupId, recipeData, isPrivate);
    if (image !== null) {
      await RecipeImageDAO.put(toGroupId, image, recipeName, isPrivate);
    } else if (await RecipeImageDAO.exists(toGroupId, recipeName, isPrivate)) {
      // Left over from the recipe this replaces, or from a deleted one
      await RecipeImageDAO.delete(toGroupId, recipeName, isPrivate);
    }
    // The list goes last, so a half-copied recipe never shows up.
    await RecipeMetaDataDAO.add(
      toGroupId,
      recipeMetaData,
      recipeName,
      isPrivate,
    );

    if (otherList) {
      await RecipeMetaDataDAO.remove(toGroupId, recipeName, !isPrivate);
      await RecipeImageDAO.delete(toGroupId, recipeName, !isPrivate);
      await RecipeDataDAO.delete(toGroupId, recipeName, !isPrivate);
    }
    return true;
  });
}
