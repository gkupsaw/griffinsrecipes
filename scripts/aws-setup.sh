#!/usr/bin/env bash
# Creates this site's AWS resources: login pool, storage bucket, GitHub deploy
# role and (optionally) the admin login. Safe to run again if it stops partway.
# Meant for AWS CloudShell, or any shell with AWS credentials and Node 20+.
set -euo pipefail

export AWS_REGION=us-east-1 AWS_DEFAULT_REGION=us-east-1
STACK=amplify-griffinsrecipesgroups-prod-sandbox-59806014ab
ROLE_STACK=griffinsrecipes-groups-github

cd "$(dirname "$0")/.."

# The stack name comes from the package name, so a rename would target another stack.
if [ "$(node -p 'require("./package.json").name')" != "griffinsrecipes-groups" ]; then
  echo "package.json has an unexpected name. Stopping before touching AWS." >&2
  exit 1
fi
if [ "$(node -p 'process.versions.node.split(".")[0]')" -lt 20 ]; then
  echo "Node 20 or newer is needed, but this is $(node -v)." >&2
  exit 1
fi

echo "AWS account: $(aws sts get-caller-identity --query Account --output text)"
read -r -p "Email for the admin login (leave blank to skip): " ADMIN_EMAIL

echo "1/4 Installing packages..."
npm ci --no-audit --no-fund

echo "2/4 Creating the login pool and storage bucket (several minutes)..."
npx ampx sandbox --once --identifier prod
aws cloudformation describe-stacks --stack-name "$STACK" --query "Stacks[0].StackStatus" --output text

echo "3/4 Creating the GitHub deploy role..."
aws cloudformation deploy --stack-name "$ROLE_STACK" \
  --template-file infra/github-deploy-role.yaml \
  --capabilities CAPABILITY_NAMED_IAM --no-fail-on-empty-changeset
ROLE_ARN=$(aws cloudformation describe-stacks --stack-name "$ROLE_STACK" --query "Stacks[0].Outputs[0].OutputValue" --output text)

echo "4/4 Admin login..."
if [ -n "$ADMIN_EMAIL" ]; then
  POOL=$(node -p 'require("./amplify_outputs.json").auth.user_pool_id')
  if aws cognito-idp admin-get-user --user-pool-id "$POOL" --username "$ADMIN_EMAIL" >/dev/null 2>&1; then
    echo "$ADMIN_EMAIL already has a login."
  else
    aws cognito-idp admin-create-user --user-pool-id "$POOL" --username "$ADMIN_EMAIL" \
      --user-attributes "Name=email,Value=$ADMIN_EMAIL" Name=email_verified,Value=true \
      --desired-delivery-mediums EMAIL >/dev/null
    echo "Emailed a temporary password to $ADMIN_EMAIL."
  fi
else
  echo "Skipped."
fi

echo
echo "All done. Deploy role:"
echo "$ROLE_ARN"
