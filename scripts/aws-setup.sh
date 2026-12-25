#!/usr/bin/env bash
# Creates or updates this site's AWS resources: login pool, storage bucket, GitHub
# deploy role and the admin login. Safe to run again, on a live site too.
# Meant for AWS CloudShell, or any shell with AWS credentials and Node 20+.
set -euo pipefail

export AWS_REGION=us-east-1 AWS_DEFAULT_REGION=us-east-1
STACK=amplify-griffinsrecipesgroups-prod-sandbox-59806014ab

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
read -r -p "Email for the admin login: " ADMIN_EMAIL
if [ -z "$ADMIN_EMAIL" ]; then
  echo "An email is needed: the admin login has to be in the ADMINS group to work." >&2
  exit 1
fi

# Prints "<user pool ID> <bucket>", or nothing if the stack doesn't exist yet.
resources() {
  aws cloudformation describe-stacks --stack-name "$STACK" --output text \
    --query "Stacks[0].[Outputs[?OutputKey=='userPoolId'].OutputValue | [0], Outputs[?OutputKey=='bucketName'].OutputValue | [0]]" 2>/dev/null || true
}
BEFORE=$(resources)
if [ -n "$BEFORE" ]; then
  # Amplify can offer to delete and recreate everything when an update fails.
  # This makes AWS refuse, so recipes and logins can't be lost that way.
  aws cloudformation update-termination-protection --stack-name "$STACK" --enable-termination-protection >/dev/null
fi

echo "1/4 Installing packages..."
npm ci --no-audit --no-fund

echo "2/4 Creating the login pool and storage bucket (several minutes)..."
# No keyboard input, so nothing can answer yes to a prompt
npx ampx sandbox --once --identifier prod </dev/null
AFTER=$(resources)
STATUS=$(aws cloudformation describe-stacks --stack-name "$STACK" --query "Stacks[0].StackStatus" --output text)
echo "$STATUS"
case "$STATUS" in
  CREATE_COMPLETE | UPDATE_COMPLETE) ;;
  *) echo "The update did not finish. The site keeps its previous setup." >&2; exit 1 ;;
esac
if [ -n "$BEFORE" ] && [ "$BEFORE" != "$AFTER" ]; then
  echo "The login pool or bucket changed: was '$BEFORE', now '$AFTER'. Stop and check before using the site." >&2
  exit 1
fi
aws cloudformation update-termination-protection --stack-name "$STACK" --enable-termination-protection >/dev/null
POOL=${AFTER%%[[:space:]]*}
# Amplify can report success after a failed deploy, so check the result itself
if ! aws cognito-idp get-group --user-pool-id "$POOL" --group-name ADMINS >/dev/null; then
  echo "The new permissions were not applied. See the messages above." >&2
  exit 1
fi

echo "3/4 Creating the GitHub deploy role..."
bash scripts/aws-role.sh

echo "4/4 Admin login..."
if aws cognito-idp admin-get-user --user-pool-id "$POOL" --username "$ADMIN_EMAIL" >/dev/null 2>&1; then
  echo "$ADMIN_EMAIL already has a login."
else
  if [ -n "$BEFORE" ]; then
    read -r -p "$ADMIN_EMAIL has no login yet. Create it, with full admin access? (y/N) " ANSWER
    if [ "$ANSWER" != "y" ]; then
      echo "Stopped. Run this again with the right email to finish." >&2
      exit 1
    fi
  fi
  aws cognito-idp admin-create-user --user-pool-id "$POOL" --username "$ADMIN_EMAIL" \
    --user-attributes "Name=email,Value=$ADMIN_EMAIL" Name=email_verified,Value=true \
    --desired-delivery-mediums EMAIL >/dev/null
  echo "Emailed a temporary password to $ADMIN_EMAIL."
fi
aws cognito-idp admin-add-user-to-group --user-pool-id "$POOL" --username "$ADMIN_EMAIL" --group-name ADMINS
echo "$ADMIN_EMAIL is the admin."

echo
echo "All done."
