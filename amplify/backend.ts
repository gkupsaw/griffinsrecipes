import { defineBackend } from "@aws-amplify/backend";
import { auth } from "./auth/resource";
import { storage } from "./storage/resource";

const backend = defineBackend({
  auth,
  storage,
});

// Every signed-in user is the admin, so nobody may register themselves.
// Hiding the sign-up form is not enough: Cognito's SignUp API is public unless
// it is turned off here. Create the admin login from the AWS console instead.
backend.auth.resources.cfnResources.cfnUserPool.adminCreateUserConfig = {
  allowAdminCreateUserOnly: true,
};
