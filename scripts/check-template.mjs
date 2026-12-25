// Checks the access rules that keep groups apart in the generated AWS template.
import { readdirSync, readFileSync } from "node:fs";

const dir = process.argv[2];
const resources = readdirSync(dir)
  .filter((file) => file.endsWith(".template.json"))
  .flatMap((file) =>
    Object.entries(
      JSON.parse(readFileSync(`${dir}/${file}`, "utf8")).Resources ?? {},
    ),
  );
const ofType = (type) =>
  resources.filter(([, r]) => r.Type === type).map(([, r]) => r.Properties);
const statements = ofType("AWS::IAM::Policy").flatMap(
  (p) => p.PolicyDocument.Statement,
);

const checks = {
  "nobody can register themselves":
    ofType("AWS::Cognito::UserPool")[0]?.AdminCreateUserConfig
      ?.AllowAdminCreateUserOnly === true,
  "the group ID can't be changed": ofType(
    "AWS::Cognito::UserPool",
  )[0]?.Schema.some((a) => a.Name === "groupId" && a.Mutable === false),
  "people can't write their group ID":
    JSON.stringify(
      ofType("AWS::Cognito::UserPoolClient")[0]?.WriteAttributes,
    ) === '["email"]',
  "the group ID becomes a session tag":
    ofType("AWS::Cognito::IdentityPoolPrincipalTag")[0]?.PrincipalTags
      ?.groupId === "custom:groupId",
  "two roles accept session tags":
    ofType("AWS::IAM::Role").filter((r) =>
      JSON.stringify(r.AssumeRolePolicyDocument).includes("sts:TagSession"),
    ).length === 2,
  "every group-login rule requires a group ID":
    statements.filter((s) => JSON.stringify(s).includes("PrincipalTag"))
      .length === 3 &&
    statements
      .filter((s) => JSON.stringify(s).includes("PrincipalTag"))
      .every((s) => s.Condition?.StringLike?.["aws:PrincipalTag/groupId"]),
};

let failed = false;
for (const [name, ok] of Object.entries(checks)) {
  console.log(`${ok ? "ok  " : "FAIL"} ${name}`);
  failed ||= !ok;
}
process.exit(failed ? 1 : 0);
