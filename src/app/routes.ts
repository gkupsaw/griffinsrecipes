// Relative links, so the site works at a domain root or under a sub-path.
// Every page sits one level deep, so these resolve the same from all of them.

const GROUP_ID = /^[A-Za-z0-9_-]{22}$/;

function href(page: string, params: Record<string, string>): string {
  return `${page}?${new URLSearchParams(params).toString()}`;
}

export const homeHref = () => "./";
export const adminHref = () => "admin";
export const signinHref = () => "signin";
export const groupHref = (group: string) => href("group", { group });
export const importHref = (group: string) => href("import", { group });
export const uploadHref = (
  group: string,
  params: Record<string, string> = {},
) => href("upload", { group, ...params });
export const recipeHref = (
  group: string,
  recipename: string,
  isPrivate: boolean,
) => href("recipe", { group, recipename, private: String(isPrivate) });

/** The group in the current URL, or null if it is missing or malformed. */
export function getGroupIdFromUrl(): string | null {
  const id = new URLSearchParams(window.location.search).get("group");
  return id !== null && GROUP_ID.test(id) ? id : null;
}
