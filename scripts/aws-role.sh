#!/usr/bin/env bash
# Creates or updates the role GitHub Actions uses to build the site.
set -euo pipefail

export AWS_REGION=us-east-1 AWS_DEFAULT_REGION=us-east-1
STACK=griffinsrecipes-groups-github

cd "$(dirname "$0")/.."
aws cloudformation deploy --stack-name "$STACK" \
  --template-file infra/github-deploy-role.yaml \
  --capabilities CAPABILITY_NAMED_IAM --no-fail-on-empty-changeset
echo "Deploy role ready:"
aws cloudformation describe-stacks --stack-name "$STACK" --query "Stacks[0].Outputs[0].OutputValue" --output text
