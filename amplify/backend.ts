import { defineBackend } from "@aws-amplify/backend";
import { CfnIdentityPoolPrincipalTag } from "aws-cdk-lib/aws-cognito";
import {
  FederatedPrincipal,
  Policy,
  PolicyStatement,
  type Role,
} from "aws-cdk-lib/aws-iam";
import { auth } from "./auth/resource";
import { storage } from "./storage/resource";

const backend = defineBackend({
  auth,
  storage,
});

const { userPool, groups, identityPoolId, authenticatedUserIamRole } =
  backend.auth.resources;
const { cfnUserPool, cfnUserPoolClient } = backend.auth.resources.cfnResources;
const adminRole = groups.ADMINS.role;
const groupRole = authenticatedUserIamRole;

// Nobody may register themselves. Hiding the sign-up form is not enough:
// Cognito's SignUp API is public unless it is turned off here.
cfnUserPool.adminCreateUserConfig = { allowAdminCreateUserOnly: true };

// Signed-in people may read their group ID but never write it. Cognito needs
// the required attribute, email, to stay writable.
cfnUserPoolClient.readAttributes = [
  "email",
  "email_verified",
  "custom:groupId",
];
cfnUserPoolClient.writeAttributes = ["email"];

// Pass the group ID to AWS as a session tag. S3 compares it with the path below.
for (const role of [adminRole, groupRole]) {
  (role as Role).assumeRolePolicy?.addStatements(
    new PolicyStatement({
      actions: ["sts:TagSession"],
      principals: [
        new FederatedPrincipal("cognito-identity.amazonaws.com", {
          StringEquals: {
            "cognito-identity.amazonaws.com:aud": identityPoolId,
          },
          "ForAnyValue:StringLike": {
            "cognito-identity.amazonaws.com:amr": "authenticated",
          },
        }),
      ],
    }),
  );
}

const accessStack = backend.createStack("group-access");

new CfnIdentityPoolPrincipalTag(accessStack, "GroupIdTag", {
  identityPoolId,
  identityProviderName: userPool.userPoolProviderName,
  principalTags: { groupId: "custom:groupId" },
  useDefaults: false,
});

// What a group's shared login can do, on top of the public reads that
// amplify/storage/resource.ts gives everyone. A login without a group ID has no
// tag, so none of this applies to it.
const { bucket } = backend.storage.resources;
const groupId = "${aws:PrincipalTag/groupId}";
const DATA = ["recipe-data", "private-recipe-data"];
const LISTS = ["recipe-metadata", "private-recipe-metadata"];
const inGroup = (folders: string[]) =>
  folders.map((folder) => `${folder}/${groupId}/*`);
const hasGroup = { StringLike: { "aws:PrincipalTag/groupId": "?*" } };

new Policy(accessStack, "GroupLoginAccess", {
  roles: [groupRole],
  statements: [
    new PolicyStatement({
      actions: ["s3:GetObject", "s3:PutObject"],
      resources: inGroup([...DATA, ...LISTS]).map((path) =>
        bucket.arnForObjects(path),
      ),
      conditions: hasGroup,
    }),
    new PolicyStatement({
      actions: ["s3:DeleteObject"],
      resources: inGroup(DATA).map((path) => bucket.arnForObjects(path)),
      conditions: hasGroup,
    }),
    new PolicyStatement({
      actions: ["s3:ListBucket"],
      resources: [bucket.bucketArn],
      conditions: {
        StringLike: {
          ...hasGroup.StringLike,
          "s3:prefix": inGroup([...DATA, ...LISTS]),
        },
      },
    }),
  ],
});

// Lets the admin page create groups' logins and set their passwords.
new Policy(accessStack, "AdminManagesLogins", {
  roles: [adminRole],
  statements: [
    new PolicyStatement({
      actions: [
        "cognito-idp:AdminCreateUser",
        "cognito-idp:AdminDeleteUser",
        "cognito-idp:AdminGetUser",
        "cognito-idp:AdminSetUserPassword",
        "cognito-idp:AdminUserGlobalSignOut",
      ],
      resources: [userPool.userPoolArn],
    }),
  ],
});
