# PartyMimic Upstream

MimicPortal is based on [Roboparty/PartyMimic](https://github.com/Roboparty/PartyMimic) (`main` branch) at commit `08979361955af3acf5577338e40cc05f2088eb61`. The original MIT license and copyright notices are retained in [LICENSE](LICENSE) and [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

`main` starts from a clean root commit containing that snapshot. `mimic_portal` does **not** maintain a `partymimic` mirror branch; instead, upstream is tracked via a `partymimic` git remote pointing to the local reference clone (or the upstream GitHub repository).

## Configure and update the `partymimic` remote

Git remotes are local to each clone. Configure `partymimic` once (if not already present), then fetch upstream `main`:

```sh
git remote add partymimic ~/github/roboparty/PartyMimic   # or https://github.com/Roboparty/PartyMimic.git
git fetch partymimic main
```

If the remote already exists, verify it with `git remote -v` instead of adding it again. Fetching `partymimic/main` updates only the remote-tracking ref and does not modify `main`.

## Bring upstream changes into development

The last upstream snapshot incorporated into `main` is `08979361955af3acf5577338e40cc05f2088eb61`. After fetching `partymimic main`, review the changes since that commit. On a clean branch based on `main`, generate and apply a binary-capable diff, then resolve any conflicts:

```sh
git switch main
git pull --ff-only origin main
git switch -c integrate-partymimic
git diff --stat 08979361955af3acf5577338e40cc05f2088eb61 partymimic/main
git diff --binary 08979361955af3acf5577338e40cc05f2088eb61 partymimic/main | git apply --3way --index
```

Review the staged changes, resolve conflicts if any, check upstream license and attribution updates, and run relevant checks before committing. Update the recorded base commit in this file and in the integration commit message so it becomes the base of the next diff. Once MimicPortal diverges substantially, selectively port or cherry-pick changes from `partymimic/main` instead.
