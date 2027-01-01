---
'sanity-plugin-sortable-tree': minor
---

Hide items, a leaner item dialog, and `focusField`.

- An eye button hides and shows items, like Shopify's theme editor: hiding sets `hidden: true` on the item, and showing it again removes `hidden`. Hidden items fade in the tree, with the items nested in them. Only item types with a boolean `hidden` field get the eye (declare it with `hidden: true` to keep it out of the form), and references don't. `options.visibilityToggle: false` turns it off.
- The item dialog leaves out the item's nested items, since the tree shows them, and fits its fields instead of the Studio's minimum height of 500px.
- Opening an item no longer scrolls the document up to the tree's start. Like the Studio's arrays, it keeps the item in view.
- `options.focusField` sets the field to focus when an item opens: a path from the item like `'link'` or `'link.url'`, or a function of the item. Items without it focus their first field, as before. With `sanity-plugin-link-picker` 3.3, `focusField: 'link'` opens straight on the link's URL search or page.
