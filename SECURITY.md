# Security and privacy

Use GitHub private vulnerability reporting in the repository's Security tab when available. Include the affected version and reproduction steps using synthetic data. Keep journal records, credentials and backups out of reports.

Ruokolo is a prerendered static application. Its service worker caches application files. Journal data is stored in the browser's IndexedDB. JSON backups are readable and may contain sensitive information. [Privacy and hosting](docs/privacy.md)

## Dependency advisories

The source lockfile includes SvelteKit 2.70.4 for builds and local preview. The static production distribution has no server endpoints, remote functions or enhanced server form actions. The [remote form parsing](https://github.com/advisories/GHSA-3r8g-jcqq-3p5j), [remote query batching](https://github.com/advisories/GHSA-6cf5-gc4q-fm3x) and [enhanced form redirect](https://github.com/advisories/GHSA-pfhg-q3qv-9q6r) advisories rely on those server features. The [prerender header fix](https://github.com/advisories/GHSA-27mw-82g8-phjj) is included in this SvelteKit version. The [cookie serialization advisory](https://github.com/advisories/GHSA-pxg6-pf52-xh8x) concerns server-side cookie handling, which the static site does not use. Reassess the advisories before changing the hosting architecture or enabling server features.
