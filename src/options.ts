/**
 * Options for array fields, added to Sanity's `ArrayOptions`.
 *
 * @public
 */
export interface SortableTreeArrayOptions {
  /** Edit the array as a sortable tree. Items nest under their `children` field. */
  tree?: boolean
  /** How many levels deep items can be nested (default 3) */
  maxDepth?: number
  /**
   * The field holding each item's nested items (default `children`). It's the same field on every
   * item type that can have nested items.
   */
  childrenField?: string
  /**
   * Show the eye button that hides and shows an item (default `true`). Only item types with a
   * boolean `hidden` field get it (declare it with `hidden: true` to keep it out of the form).
   * Hiding sets `hidden: true` on the item; showing it again removes `hidden`. Hidden items fade
   * in the tree.
   */
  visibilityToggle?: boolean
  /**
   * The field to focus when an item opens in its dialog (default: the item's first field). A
   * path from the item, with dots for nested fields, like `'link.url'`. Or a function of the item
   * that returns one, to pick a field per item type or value. Items without that field fall back
   * to their first field.
   */
  focusField?: string | ((item: TreeFocusFieldContext) => string | undefined)
}

/**
 * What `options.focusField` gets when it's a function.
 *
 * @public
 */
export interface TreeFocusFieldContext {
  /** The item's value */
  value: Record<string, unknown>
  /** The item's type name, like `'navItem'` */
  type: string
}

declare module 'sanity' {
  export interface ArrayOptions<V = unknown> extends SortableTreeArrayOptions {}
}
