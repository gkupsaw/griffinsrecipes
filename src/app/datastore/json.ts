import { PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { Amplify } from "aws-amplify";
import { fetchAuthSession } from "aws-amplify/auth";
import { downloadData, list } from "aws-amplify/storage";

/** Throws if the file is missing or unreadable, so callers never mistake a failed read for an empty file and overwrite it. */
export async function readJson<T>(path: string): Promise<T> {
  const { body } = await downloadData({ path }).result;
  return JSON.parse(await body.text());
}

/** Uses the S3 client directly because the files change in place and need a no-cache header. */
export async function writeJson(path: string, value: unknown): Promise<void> {
  const amplifyS3 = Amplify.getConfig().Storage?.S3;
  if (!amplifyS3) {
    throw new Error("Could not resolve recipe data source");
  }
  const { bucket, region } = amplifyS3;
  const { credentials } = await fetchAuthSession();

  await new S3Client({ region, credentials }).send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: path,
      Body: JSON.stringify(value),
      ContentType: "application/json",
      CacheControl: "no-cache, no-store, must-revalidate",
    }),
  );
}

/** Admin only: guests cannot list. */
export async function fileExists(path: string): Promise<boolean> {
  const { items } = await list({ path, options: { listAll: true } });
  return items.some((item) => item.path === path);
}
