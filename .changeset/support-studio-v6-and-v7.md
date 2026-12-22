---
'sanity-plugin-sortable-tree': major
---

**Supports Sanity Studio v6 (6.28 or later) and v7.** On Studio 6.0 to 6.27, stay on 2.x.

- Peer dependencies: `sanity` `^6.28.0 || ^7.0.0`, `react` and `react-dom` `^19.2.2`. 6.28.0 is the first v6 release whose private-internals entry exports `SearchResultItemPreview`, which the plugin imports from there.
- `@sanity/ui` (`^4.4.16`) and `@sanity/icons` (`^5.4.1`) are regular dependencies now, not peer dependencies, at the ranges Studio 6.28 and 7 install themselves, so the plugin still shares the Studio's copies.
- Node.js 22.12 or later (`engines.node`: `>=22.12`).
- Still ESM-only, and no change to the plugin's public API.
