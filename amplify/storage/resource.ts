import { defineStorage } from "@aws-amplify/backend";

// Layout: every group's files live under its own ID.
//   group-info/groups.json                           every group, for the home page
//   group-info/<groupId>/info.json                   name shown to visitors
//   group-index/logins.json                          each group's login (admin only)
//   recipe-data/<groupId>/<recipeName>/...           public recipes
//   recipe-metadata/<groupId>/metadata.json          public recipe list
//   private-recipe-data/, private-recipe-metadata/   same, for the group and admin
//
// Everyone gets "get", never "read" or "list", so nobody can browse stored files
// that the site does not show, such as deleted recipes. What a group's own login
// can do is in amplify/backend.ts, because it depends on the group.
export const storage = defineStorage({
  name: "griffinsrecipes-groups",
  versioned: true,
  access: (allow) => {
    const admin = allow.groups(["ADMINS"]).to(["read", "write", "delete"]);
    const everyone = [allow.guest.to(["get"]), allow.authenticated.to(["get"])];

    return {
      "group-index/*": [admin],
      "group-info/*": [admin, ...everyone],
      "recipe-data/*": [admin, ...everyone],
      "recipe-metadata/*": [admin, ...everyone],
      "private-recipe-data/*": [admin],
      "private-recipe-metadata/*": [admin],
    };
  },
});
