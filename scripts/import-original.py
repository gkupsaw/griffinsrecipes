#!/usr/bin/env python3
"""Copies every recipe from the original griffins-recipes site into an existing
group here. The original bucket is only read, never changed. Recipes the group
already has are left alone, so it is safe to run again if it stops partway.

Run it in AWS CloudShell: python3 scripts/import-original.py "Group name"
"""
import json
import os
import subprocess
import sys
import tempfile

OLD_STACK = "amplify-griffinsrecipes-gkupsaw-sandbox-660bc340db"
NEW_STACK = "amplify-griffinsrecipesgroups-prod-sandbox-59806014ab"
SITE = "https://www.griffinkupsaw.com/griffinsrecipes"
INDEX = "group-info/groups.json"
OLD_INDEX = "group-index/groups.json"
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


def find_group(bucket, name):
    groups = read_json(bucket, INDEX, None) or read_json(bucket, OLD_INDEX, [])
    matches = [g for g in groups if g["name"].casefold() == name.casefold()]
    if len(matches) != 1:
        names = ", ".join(g["name"] for g in groups) or "none yet"
        problem = "More than one group is" if matches else "No group is"
        raise RuntimeError(f'{problem} called "{name}". Your groups: {names}')
    return matches[0]


def main():
    if len(sys.argv) != 2:
        raise RuntimeError("Add the group name after the script name")
    old, new = bucket_of(OLD_STACK), bucket_of(NEW_STACK)
    if old == new:
        raise RuntimeError("Both sites point at the same bucket")
    group = find_group(new, sys.argv[1].strip())
    gid = group["id"]

    old_lists = [read_json(old, f"{folder}/metadata.json", {}) for folder in LISTS]
    # No default here: a group always has both lists, so a missing one is an error.
    new_lists = [json.loads(aws("s3", "cp", f"s3://{new}/{folder}/{gid}/metadata.json", "-"))
                 for folder in LISTS]
    taken = {name for recipes in new_lists for name in recipes}

    for folder in DATA:
        recipes = {}
        for path, size in files(old, f"{folder}/").items():
            name, slash, file = path.partition("/")
            if name and slash and file:
                recipes.setdefault(name, {})[file] = size
        for name in sorted(recipes.keys() - taken):
            print(f"Copying {name}", flush=True)
            target = f"{folder}/{gid}/{name}/"
            aws("s3", "cp", f"s3://{old}/{folder}/{name}/", f"s3://{new}/{target}",
                "--recursive", "--only-show-errors")
            copied = files(new, target)
            if any(copied.get(file) != size for file, size in recipes[name].items()):
                raise RuntimeError(f'The copy of "{name}" does not match the original')

    # The lists go last, so a recipe only shows up once its files are in place.
    added = []
    for folder, theirs, ours in zip(LISTS, old_lists, new_lists):
        fresh = {name: info for name, info in theirs.items() if name not in taken}
        if fresh:
            write_json(new, f"{folder}/{gid}/metadata.json", {**ours, **fresh})
        added.append(len(fresh))

    skipped = sorted(taken & {name for recipes in old_lists for name in recipes})
    if skipped:
        print(f"\nAlready in the group, left alone: {', '.join(skipped)}")
    print(f'\nAll done. Added {added[0]} public and {added[1]} private recipes to "{group["name"]}".')


if __name__ == "__main__":
    try:
        main()
    except (RuntimeError, KeyboardInterrupt, EOFError) as e:
        sys.exit(f"\nStopped: {e or 'cancelled'}")
