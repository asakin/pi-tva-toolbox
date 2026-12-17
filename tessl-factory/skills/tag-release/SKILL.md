---
name: tag-release
description: Tag the merged toolbox release PR so GitHub Actions publishes its packages.
schemas:
  inputs:
    $ref: ./schemas/inputs.schema.json
---

Read PR_NUMBER from the action inputs. Use the GitHub API for asakin/pi-tva-toolbox throughout. The release is ready when the tag for the approved version points to the exact commit GitHub recorded for this merged PR.

Verify the PR is merged into main in this repository. Its title must be exactly `release: vX.Y.Z` for a stable numeric version. Read `package.json` and `CHANGELOG.md` at its `merge_commit_sha`. Confirm the PR changed the root version to X.Y.Z and the tagged changelog section contains release notes. Verify the library, extensions and exact internal pins match the lockstep version described in CONTRIBUTING.md. Stop and report any mismatch. Read files as data through the API; this job requires no checkout or package installation.

Create the lightweight tag with GitHub’s create-reference API, using `refs/tags/vX.Y.Z` and that merge SHA. On an existing tag or concurrent creation, resolve the tag to its commit (peel an annotated tag). A matching commit completes the run. Report a conflicting commit without moving the tag. Report other GitHub failures as failures. The tag push starts the Publish workflow, which owns npm publication and the GitHub Release.
