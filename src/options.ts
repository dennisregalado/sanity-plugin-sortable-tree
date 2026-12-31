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
}

declare module 'sanity' {
  export interface ArrayOptions<V = unknown> extends SortableTreeArrayOptions {}
}
