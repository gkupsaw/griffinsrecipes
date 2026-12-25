# Griffin's Recipes: groups

A multi-group version of [griffins-recipes](https://github.com/gkupsaw/griffins-recipes). One admin login manages any number of groups, and each group has its own recipes and its own link. It shares no code history, AWS resources or Worker with the original.

## How it works

| Who | Can do |
| --- | --- |
| Admin (the only login) | Create, rename and delete groups; add, edit and delete recipes; see private recipes |
| Anyone with a group's link | See that group's public recipes |
| Anyone else | Nothing. Groups are not listed anywhere, and storage does not let visitors list files |

A group's link contains a random 128-bit ID. Anyone who has the link can open it or pass it on. To cut off access, delete the group.

- `amplify/`: Cognito login (self sign-up is off) and the S3 bucket. The file layout and access rules are in `amplify/storage/resource.ts`.
- `cloudflare/recipe-import/`: the Worker behind "Import a recipe from another website".
- `infra/github-deploy-role.yaml`: the AWS role GitHub Actions uses to build the site.
- GitHub Pages hosts the site. A push to `main` deploys it.

## First-time setup

You need AWS credentials for your account. `bash scripts/aws-setup.sh` does steps 1, 2 and 5 in one go, and also works in AWS CloudShell.

1. Create the login pool and bucket:

   ```bash
   npm ci
   npx ampx sandbox --once --identifier prod
   ```

   This must create a stack called `amplify-griffinsrecipesgroups-prod-sandbox-59806014ab`. The name comes from `name` in `package.json` plus the identifier, so don't change either one.

2. Create the deploy role and print its ARN:

   ```bash
   aws cloudformation deploy --region us-east-1 \
     --stack-name griffinsrecipes-groups-github \
     --template-file infra/github-deploy-role.yaml \
     --capabilities CAPABILITY_NAMED_IAM
   aws cloudformation describe-stacks --region us-east-1 \
     --stack-name griffinsrecipes-groups-github \
     --query "Stacks[0].Outputs[0].OutputValue" --output text
   ```

3. Deploy the recipe-import Worker (it has its own name, so the original's is untouched):

   ```bash
   cd cloudflare/recipe-import && npm ci && npx wrangler deploy
   ```

4. In the GitHub repo's settings, set Pages > Source to **GitHub Actions**. Then add these under Secrets and variables > Actions > **Variables**:

   - `AWS_DEPLOY_ROLE_ARN`: the ARN from step 2
   - `NEXT_PUBLIC_RECIPE_IMPORT_URL`: `https://griffinsrecipes-import.gkup.workers.dev`

5. In the AWS console, open the new Cognito user pool and create one user with your email. You choose the real password at first sign-in.

6. Run the "Deploy Next.js site to Pages" workflow from the Actions tab. Until `AWS_DEPLOY_ROLE_ARN` is set, the workflow skips itself.

`npx ampx sandbox delete --identifier prod` deletes the live site's login and storage. Don't run it unless you mean to.

### Moving to another URL

Set the custom domain in the repo's Pages settings and add its DNS record. Links in the app are relative, so no code changes. Add the new origin to `ALLOWED_ORIGIN` in `cloudflare/recipe-import/wrangler.jsonc` and redeploy the Worker.

## Local development

```bash
npx ampx sandbox --identifier dev   # a separate test backend
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). To run the pre-push checks, use `git config core.hooksPath .githooks`.
