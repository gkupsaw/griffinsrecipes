import { defineStorage } from "@aws-amplify/backend";

// Layout: every group's files live under its own ID.
//   group-index/groups.json                          every group (admin only)
//   group-info/<groupId>/info.json                   name shown to visitors
//   recipe-data/<groupId>/<recipeName>/...           public recipes
//   recipe-metadata/<groupId>/metadata.json          public recipe list
//   private-recipe-data/, private-recipe-metadata/   same, admin only
//
// Guests get "get", never "read" or "list". "read" includes listing, which
// would let anyone enumerate the group IDs and defeat link-only groups.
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
