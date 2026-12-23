# Astro content-cache writes on Windows

`astro@6.4.8.patch` retries atomic cache-file renames when Windows returns
`EPERM`, `EACCES`, or `EBUSY` while another reader briefly holds the destination.
It allows eight retries with increasing delays, totaling at most 1.8 seconds.
Other errors and locks that outlast the retry window still fail, preserving the
previous cache file. Other platforms keep the original behavior.

The patch is registered in `pnpm-workspace.yaml` and `pnpm-lock.yaml`; Astro is
pinned to 6.4.8 so reinstalling dependencies retains this fix. Reassess the patch
when upgrading Astro. Patch files use LF line endings to keep their hashes stable
across Windows and Linux checkouts.

Run `node --test tests/astro-cache-writes.test.mjs` using the repository's Node.js
version. The Windows tests include a real file reader that temporarily prevents
renaming the cache, recovery from transient errors, and persistent-error handling.
