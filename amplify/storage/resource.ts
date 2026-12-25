import { defineStorage } from "@aws-amplify/backend";

// Layout: every group's files live under its own ID.
//   group-info/groups.json                           every group, for the home page
//   group-index/groups.json                          old copy of that list, unused
//   group-info/<groupId>/info.json                   name shown to visitors
//   recipe-data/<groupId>/<recipeName>/...           public recipes
//   recipe-metadata/<groupId>/metadata.json          public recipe list
//   private-recipe-data/, private-recipe-metadata/   same, admin only
//
// Guests get "get", never "read" or "list", so nobody can browse stored files
// that the site does not show, such as deleted recipes.
export const storage = defineStorage({
  name: "griffinsrecipes-groups",
  versioned: true,
  access: (allow) => ({
    "group-index/*": [allow.authenticated.to(["read", "write", "delete"])],
    "group-info/*": [
      allow.authenticated.to(["read", "write", "delete"]),
      allow.guest.to(["get"]),
    ],
    "recipe-data/*": [
      allow.authenticated.to(["read", "write", "delete"]),
      allow.guest.to(["get"]),
    ],
    "recipe-metadata/*": [
      allow.authenticated.to(["read", "write", "delete"]),
      allow.guest.to(["get"]),
    ],
    "private-recipe-data/*": [
      allow.authenticated.to(["read", "write", "delete"]),
    ],
    "private-recipe-metadata/*": [
      allow.authenticated.to(["read", "write", "delete"]),
    ],
  }),
});
