# Branching Strategy

## Branch roles

- `main` is the production source of truth. Do not develop features directly on it.
- `feat/<name>`, `fix/<name>`, and `docs/<name>` branches hold focused changes.
- `pre-deployment/<name>` is an integration branch created from the latest `main` before a change is promoted.

## Promote a change

1. Fetch the latest `main` and create a focused feature, fix, or docs branch from it.
2. Implement and validate the change, commit it, and push the branch.
3. Create `pre-deployment/<name>` from the latest `main`.
4. Merge the focused branch into the pre-deployment branch with `--no-ff` so its history is explicit.
5. Push the pre-deployment branch and open a pull request from it to `main`.
6. Wait for required checks, then merge the pull request with GitHub's **Create a merge commit** option. Do not squash or rebase this promotion merge.
7. Verify the commit on `main`, then smoke-test the deployed frontend and API. A successful deployment check confirms deployment completion, not application runtime health.

Example:

```bash
git fetch origin main
git switch -c feat/example origin/main
# Make and test the change, then commit and push.

git switch -c pre-deployment/example origin/main
git merge --no-ff feat/example
git push --set-upstream origin pre-deployment/example
```

## Roll back a promoted change

Revert the **outer merge commit** that brought the pre-deployment branch into `main`. The `-m 1` option preserves the first parent (`main`) and reverses the changes introduced by the merged branch. Do not reset or rewrite `main`.

```bash
git switch -c revert/example origin/main
git revert -m 1 <main-merge-commit-sha>
git push --set-upstream origin revert/example
```

Open a pull request from the revert branch to `main` and merge it after checks pass.

## Hydration tracker rollout

The hydration tracker followed this path:

`feat/hydration-tracker` → `pre-deployment/hydration-tracker` → [PR #28](https://github.com/anuragino/Nutrify/pull/28) → `main`

The outer merge commit is `51cf5a23242f14d98ff7625e424d7df1be45e373`. Reverting that commit with `git revert -m 1` removes the rollout as one change.
