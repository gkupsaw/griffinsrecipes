import { defineAuth } from "@aws-amplify/backend";

// Two kinds of login share this pool:
//   - the admin, who is in the ADMINS group and can do everything
//   - one shared login per recipe group, marked with that group's ID
export const auth = defineAuth({
  loginWith: {
    email: true,
  },
  groups: ["ADMINS"],
  userAttributes: {
    // Decides which group's files a login can reach, so it can never be changed.
    "custom:groupId": { dataType: "String", mutable: false },
  },
});
