# sanity-plugin-sortable-tree

## 3.3.0

### Minor Changes

- Hide items, a leaner item dialog, and `focusField`.

  - An eye button hides and shows items, like Shopify's theme editor: hiding sets `hidden: true` on the item, and showing it again removes `hidden`. Hidden items fade in the tree, with the items nested in them. Only item types with a boolean `hidden` field get the eye (declare it with `hidden: true` to keep it out of the form), and references don't. `options.visibilityToggle: false` turns it off.
  - The item dialog leaves out the item's nested items, since the tree shows them, and fits its fields instead of the Studio's minimum height of 500px.
  - Opening an item no longer scrolls the document up to the tree's start. Like the Studio's arrays, it keeps the item in view.
  - `options.focusField` sets the field to focus when an item opens: a path from the item like `'link'` or `'link.url'`, or a function of the item. Items without it focus their first field, as before. With `sanity-plugin-link-picker` 3.3, `focusField: 'link'` opens straight on the link's URL search or page.

## 3.2.0

### Minor Changes

- Each row's actions are now in the Studio's own array item menu (**⋯**), in place of the Edit, Remove and "Add nested item" (**+**) buttons. Like the rest of the row's actions, it shows on hover, on keyboard focus, and always on touch screens.

  - Items: Remove, Copy, Duplicate, Add item before, Add item after, and the tree's **Add nested item** (now also on items that already have nested items). With several item types, adding asks for the type first, like the Studio's insert menu.
  - References: Remove, Replace, Copy, Duplicate, Add item before, Add item after and Open in new tab, like the Studio's reference items.
  - Duplicate copies the item with everything nested in it, under new keys, right after it. Copy puts it on the Studio's clipboard, to paste with the field's Paste action.
  - Click a row to edit it (no more Edit button). The menu and its labels use the Studio's own strings, so they follow the Studio's language.
  - `disableActions` now also hides `'addBefore'`, `'addAfter'`, `'copy'` and `'duplicate'`.

## 3.1.0

### Minor Changes

- Tree rows are as compact as the Studio's native arrays: 47px per row instead of 55px, for items and references alike. The compact preview now fills the row's button directly, without extra padding around it.
- The reference search lists its results with the same compact previews while you type, so they no longer show a subtitle.
- An empty tree looks like the Studio's own empty array: centered text, and the error color when the list is empty but required.

## 3.0.0

### Major Changes

- **Requires Sanity Studio v7.** Studio v6 is no longer supported: stay on 2.x for v6.

  - Peer dependencies: `sanity` `^7.0.0`, `react` and `react-dom` `^19.3.1` (`react-dom` is now listed as a peer). `@sanity/ui` and `@sanity/icons` keep their ranges.
  - Node.js 22.21 or later (`engines.node`: `>=22.21`), like Studio v7.
  - `@sanity/util` dependency upgraded to `^7.0.0`, the version Studio v7 installs.
  - No change to the plugin's public API: `sortableTree`, `SortableTreeInput`, `validateTreeDepth`, `sortableTreeLocaleNamespace` and the exported types are the same.
  - Internally, the plugin now imports its translation helpers from `sanity/i18n`, reads the workspace with `useWorkspace`, and imports the Studio's document search (`createSearch`) and search-result preview (`SearchResultItemPreview`) from Studio v7's private-internals entry points, which have no public equivalent.

## 2.6.0

### Minor Changes

- **New**

  - `options.childrenField`: nested items can live in a field other than `children` (e.g. `subpages`).
  - `validateTreeDepth()`: a custom validation rule that flags items nested deeper than `maxDepth` (e.g. written through the API), with the error on the item's own row. It reads `maxDepth` and `childrenField` from the field's options.
  - The items you expand or collapse are remembered in the browser (per user, document and field) for the next time you open the document. The document itself still never changes.

  **Fixes**

  - Read-only trees (read-only fields or documents, the published perspective, releases) open their items again, to read their fields, and read-only references open their document in a pane. Their rows are no longer greyed out.
  - Items nested deeper than `maxDepth` show in the tree instead of as blank rows, so they can be moved up or removed.
  - The validation icon on a reference row no longer opens its replace search.
  - Editing an item no longer re-renders every row of the tree: only the edited item and the items around it.

## 2.5.0

### Minor Changes

- Each nested list starts with a small "Add item" button, centered between two lines like the "Show all N items" toggle (like the blocks in Shopify's theme editor). Items with children no longer show the "Add nested item" action on their row; items without children still show it on hover, with Edit and Remove.

## 2.4.0

### Minor Changes

- Calmer tree: nested lists no longer get their own "Add item" button. Items with children always show their "Add nested item" action instead, at the end of the row, and the tree's own "Add item" button sits below the tree, like the Studio's arrays.

## 2.3.0

### Minor Changes

- Long lists show their first items and "Show all N items", like the Studio's own arrays. Every list collapses on its own (the root and each item's nested items), after the array field's `options.collapseItemsAfter` (the tree field for the root, the `children` field for nested lists; `false` never collapses), or the workspace's `form.arrays.collapseItems` (4 by default). A list opens when an item is added to it or the Studio focuses one of its hidden items. The "Expand all" and "Collapse all" buttons are gone.

### Patch Changes

- A picked reference whose document is open in a pane is highlighted blue, like the Studio's reference input. Clicking anywhere in the reference search's popover (its scrollbar or heading) no longer closes the search. The row's "+" shows an "Add item" tooltip, also when it opens a menu of types.

## 2.2.0

### Minor Changes

- References get their own search in the row instead of the Studio's reference input: focusing it opens a popover listing the documents the reference can point to, narrowed down as you type. It's the Studio's own search (every type in `to`, search configuration and strategy, perspective, `options.filter`), weak reference types stay weak, and documents that only exist as drafts are referenced weakly until published.
- A picked reference sits in the row like any other item, with the document's preview and status. Clicking it opens the document in a pane to the right, and the row stays selected while it's open; its pencil searches for a replacement. Searching and picked rows are the same size, so nothing shifts.
- The **Add item** type menu is now as wide as its items and centered under the button.

## 2.1.1

### Patch Changes

- Smoother dragging in long trees: rows that stay off-screen jump to their new place instead of sliding, rows whose only change is their position no longer re-render, and the drop no longer forces an extra layout

## 2.1.0

### Minor Changes

- Production pass: safer edits, Sanity-native behavior, translations.

  **Fixes**

  - Reordering or removing an item no longer deletes fields named `id`, `index`, `depth`,
    `parentId` or `collapsed` from every item in the tree.
  - Edits are sent as targeted patches (`unset` + `insert` by `_key`, like the Studio's own array
    input) instead of replacing the whole array, so concurrent edits by other people are kept.
  - "Add item" is disabled for read-only fields and documents (published perspective, releases that
    aren't selected, missing permissions), and the tree never writes to a document on open.
  - New items get the schema's `initialValue`.
  - Named array types with `options.tree` now get the tree, and arrays of primitives keep the
    default input.
  - Malformed nested data (non-array `children`, items without `_key`) no longer crashes the form,
    and the field falls back to the default array input if the tree ever throws.
  - Nested items open reliably in the Studio's dialogs.

  **Improvements**

  - "Add item" opens a type menu for lists with several item types (it was disabled).
  - Edit and Remove also show on keyboard focus, and always on touch screens.
  - `options.sortable: false` and `disableActions: ['add' | 'remove']` are respected.
  - Items whose nested data can't be shown get a note instead of silently hiding it.
  - Validation errors and warnings show on rows, styled like the Studio's array items; collapsed
    items show their hidden children's errors.
  - "Add nested item" action on items without children.
  - Expand all / Collapse all, and collapsed items expand when the Studio focuses inside them.
  - Keyboard dragging moves one position per arrow key (dnd-kit 0.5).
  - Strings are translatable through the `sortable-tree` locale namespace (exported as
    `sortableTreeLocaleNamespace`), with an English bundle.
  - Accessible labels for icon buttons, and localized screen reader announcements while dragging.
  - Fewer re-renders: hovering and editing no longer re-render the whole tree.
  - Dragging looks like the Studio's own array input: the row itself lifts and the other rows slide
    aside (no more ghost overlay or tinted placeholder).
  - Long trees stay smooth: above 150 rows, only the rows near the viewport are rendered (500-item
    drag at about 60 fps, initial render roughly halved).
  - Item previews go through the Studio's preview pipeline (`PreviewProps.renderDefault`).
  - dnd-kit 0.5.

  **Types**

  - `SortableTreeInput` takes `ArrayOfObjectsInputProps` (it was needlessly generic).
  - `Item` allows any field (`[field: string]: unknown`), matching real array items.
  - The `react` peer range is `^19.2`, which Sanity Studio v6 already requires.

- References in the tree: a tree array can mix items with references to documents, at any depth.

  - References are leaves: they can't hold children, nothing can be dropped into one (also while
    dragging), and they move anywhere a reference is allowed, keeping `_ref`, `_weak` and
    `_strengthenOnPublish`.
  - They're edited in their row, without a dialog: a picked reference shows the document's preview
    and status (click it to open the document in a pane), with a pencil to replace it; an empty one
    shows the Studio's reference search, without its Create button. Adding a reference focuses
    its search.
  - Opening a nested reference no longer opens its parent item's dialog.

## 2.0.0

### Major Changes

- Requires Sanity Studio v6. Uses `@sanity/ui` 4 and `@sanity/icons` 5 natively, as peer
  dependencies shared with the Studio. On Sanity Studio v5, stay on `sanity-plugin-sortable-tree@^1`.

## 1.x

Sanity Studio v5 support. See the [GitHub releases](https://github.com/dennisregalado/sanity-plugin-sortable-tree/releases)
for details.
