#!/usr/bin/env python3
"""One-time copy of every recipe from the original griffins-recipes site into a
new group here. The original bucket is only read, never changed.

Run it in AWS CloudShell: python3 scripts/import-original.py
"""
import json
import os
import secrets
import subprocess
import sys
import tempfile
import time

OLD_STACK = "amplify-griffinsrecipes-gkupsaw-sandbox-660bc340db"
NEW_STACK = "amplify-griffinsrecipesgroups-prod-sandbox-59806014ab"
SITE = "https://www.griffinkupsaw.com/griffinsrecipes"
INDEX = "group-index/groups.json"
DATA = ["recipe-data", "private-recipe-data"]
LISTS = ["recipe-metadata", "private-recipe-metadata"]

os.environ.update(AWS_REGION="us-east-1", AWS_DEFAULT_REGION="us-east-1", AWS_PAGER="")


def aws(*args):
    done = subprocess.run(["aws", *args], stdout=subprocess.PIPE, text=True)
    if done.returncode:
        raise RuntimeError(f"aws {args[0]} {args[1]} failed (details above)")
    return done.stdout


def bucket_of(stack):
    out = aws("cloudformation", "describe-stacks", "--stack-name", stack,
              "--query", "Stacks[0].Outputs", "--output", "json")
    names = [o["OutputValue"] for o in json.loads(out) or [] if o["OutputKey"] == "bucketName"]
    if len(names) != 1:
        raise RuntimeError(f"Could not find the storage bucket of {stack}")
    return names[0]


def files(bucket, prefix):
    """{path after the prefix: size}"""
    out = aws("s3api", "list-objects-v2", "--bucket", bucket, "--prefix", prefix,
              "--query", "Contents[].[Key,Size]", "--output", "json")
    return {key[len(prefix):]: size for key, size in json.loads(out or "null") or []}


def read_json(bucket, key, default):
    if "" not in files(bucket, key):
        return default
    return json.loads(aws("s3", "cp", f"s3://{bucket}/{key}", "-"))


def write_json(bucket, key, value):
    with tempfile.NamedTemporaryFile("w", suffix=".json", encoding="utf-8") as f:
        json.dump(value, f)
        f.flush()
        aws("s3", "cp", f.name, f"s3://{bucket}/{key}", "--only-show-errors",
            "--content-type", "application/json",
            "--cache-control", "no-cache, no-store, must-revalidate")


def main():
    old, new = bucket_of(OLD_STACK), bucket_of(NEW_STACK)
    if old == new:
        raise RuntimeError("Both sites point at the same bucket")

    name = input("Name for the new group [Griffin's Recipes]: ").strip() or "Griffin's Recipes"
    if any(g["name"] == name for g in read_json(new, INDEX, [])):
        raise RuntimeError(f'A group called "{name}" already exists. Nothing was copied.')

    lists = {folder: read_json(old, f"{folder}/metadata.json", {}) for folder in LISTS}
    group = secrets.token_urlsafe(16)

    try:
        for folder in DATA:
            source = files(old, f"{folder}/")
            print(f"Copying {len(source)} files from {folder}...", flush=True)
            if source:
                aws("s3", "cp", f"s3://{old}/{folder}/", f"s3://{new}/{folder}/{group}/",
                    "--recursive", "--only-show-errors")
            if files(new, f"{folder}/{group}/") != source:
                raise RuntimeError(f"The copy of {folder} does not match the original")
        for folder in LISTS:
            write_json(new, f"{folder}/{group}/metadata.json", lists[folder])
        write_json(new, f"group-info/{group}/info.json", {"name": name})
        # The index goes last, so the group only appears once it is complete.
        groups = read_json(new, INDEX, [])
        created = {"id": group, "name": name, "createdMilliseconds": int(time.time() * 1000)}
        write_json(new, INDEX, [*groups, created])
    except BaseException:
        print("Stopped early. Clearing the partial copy from the new site...", file=sys.stderr)
        for folder in [*DATA, *LISTS, "group-info"]:
            subprocess.run(["aws", "s3", "rm", f"s3://{new}/{folder}/{group}/",
                            "--recursive", "--only-show-errors"])
        raise

    public, private = (len(lists[folder]) for folder in LISTS)
    print(f'\nAll done. "{name}" has {public} public and {private} private recipes.')
    print(f"{SITE}/group?group={group}")


if __name__ == "__main__":
    try:
        main()
    except (RuntimeError, KeyboardInterrupt, EOFError) as e:
        sys.exit(f"\nNot copied: {e or 'cancelled'}")
