# Organization activity images

Run `node scripts/org-activity.mjs` with Node.js 24 or newer. The script uses
`GH_TOKEN`, `GITHUB_TOKEN`, or the local GitHub CLI login, in that order.
It only requests public organization repositories and filters out private data again
before aggregation. No token or author details are written to the generated files.

One standalone SVG, `profile/assets/activity.svg`, contains the 3D calendar,
star and repository counts, a language donut chart, and monthly commit totals.
Its aggregate data is saved alongside it in `activity.json`.
Run `node scripts/org-activity.mjs --render-only` to redraw it without API requests.
Run `node --test scripts/org-activity.test.mjs` to check aggregation.

The calendar covers 365 UTC dates, ending today. Commits are taken from each public
repository's default branch and deduplicated across repositories by SHA. Merge
commits, automated commits, archived repositories, and fork history are included.
These are repository-history statistics, not a measure of work done by organization
members: upstream commits may predate a fork joining Sumire Labs. Other branches
are not included. Language proportions count repositories by their primary language;
repositories with no detected language are omitted from that bar. Merged PRs cover
30 UTC dates, ending today, across public repositories in the organization.

The workflow updates daily around 04:23 JST (19:23 UTC), or can be run manually.
The default GitHub Actions token is sufficient for public reads and committing
assets to this repository. Branch protection that prevents bot pushes must be
handled through the repository's normal PR process; the workflow does not bypass it.
API errors abort generation rather than publishing a partially collected snapshot.

Design polish follows [unslop](https://heydamir.design/unslop) by
[Damir Sokolovsky (@heydamir)](https://x.com/heydamir), licensed under CC BY 4.0.
