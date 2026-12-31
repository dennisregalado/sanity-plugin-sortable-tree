---
'sanity-plugin-sortable-tree': minor
---

Each row's actions are now in the Studio's own array item menu (**⋯**), in place of the Edit, Remove and "Add nested item" (**+**) buttons. Like the rest of the row's actions, it shows on hover, on keyboard focus, and always on touch screens.

- Items: Remove, Copy, Duplicate, Add item before, Add item after, and the tree's **Add nested item** (now also on items that already have nested items). With several item types, adding asks for the type first, like the Studio's insert menu.
- References: Remove, Replace, Copy, Duplicate, Add item before, Add item after and Open in new tab, like the Studio's reference items.
- Duplicate copies the item with everything nested in it, under new keys, right after it. Copy puts it on the Studio's clipboard, to paste with the field's Paste action.
- Click a row to edit it (no more Edit button). The menu and its labels use the Studio's own strings, so they follow the Studio's language.
- `disableActions` now also hides `'addBefore'`, `'addAfter'`, `'copy'` and `'duplicate'`.
