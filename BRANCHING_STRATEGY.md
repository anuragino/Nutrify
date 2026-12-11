# Branching Strategy

## Branch roles

- `main` is the production source of truth. Do not develop features directly on it.
- `feat/<name>`, `fix/<name>`, and `docs/<name>` branches hold focused changes.
- `pre-deployment/<name>` is a feature-specific promotion branch created from the latest `main`.
- `pre-deployment-base` is the shared integration branch. Merge approved feature-specific promotion branches into it, then open the only production pull request from `pre-deployment-base` to `main`.

## Promote a change

1. Fetch the latest `main` and create a focused feature, fix, or docs branch from it.
2. Implement and validate the change, commit it, and push the branch.
3. Create `pre-deployment/<name>` from the latest `main`, merge the focused branch into it with `--no-ff`, and push it.
4. Before a promotion cycle, update `pre-deployment-base` with the latest `origin/main`.
5. Merge every approved, not-yet-promoted `pre-deployment/<name>` branch into `pre-deployment-base` with `--no-ff`.
6. Push `pre-deployment-base` and open one pull request from it to `main` for the combined release.
7. Wait for required checks, then merge the pull request with GitHub's **Create a merge commit** option. Do not squash or rebase this promotion merge.
8. Verify the commit on `main`, then smoke-test the deployed frontend and API. A successful deployment check confirms deployment completion, not application runtime health.

Example:

```bash
git fetch origin main
git switch -c feat/example origin/main
# Make and test the change, then commit and push.
git push --set-upstream origin feat/example

git switch -c pre-deployment/example origin/main
git merge --no-ff feat/example
git push --set-upstream origin pre-deployment/example

# Create the shared branch once; on later cycles, switch to it and merge origin/main first.
git switch -c pre-deployment-base origin/main
git merge --no-ff pre-deployment/example
git push --set-upstream origin pre-deployment-base
```

## Roll back a promoted change

Revert the **outer merge commit** that brought `pre-deployment-base` into `main`. The `-m 1` option preserves the first parent (`main`) and reverses the changes introduced by the combined release. Do not reset or rewrite `main`.

```bash
git switch -c revert/example origin/main
git revert -m 1 <main-merge-commit-sha>
git push --set-upstream origin revert/example
```

Open a pull request from the revert branch to `main` and merge it after checks pass.

## Hydration tracker rollout

Before the shared integration branch was adopted, the hydration tracker followed this path:

`feat/hydration-tracker` → `pre-deployment/hydration-tracker` → [PR #28](https://github.com/anuragino/Nutrify/pull/28) → `main`

The outer merge commit is `51cf5a23242f14d98ff7625e424d7df1be45e373`. Reverting that commit with `git revert -m 1` removes the rollout as one change.
