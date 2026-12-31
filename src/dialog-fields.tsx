import {createContext, useContext} from 'react'
import {type FieldProps, type Path} from 'sanity'

import {isRecord} from './utils'

/** The tree whose item dialogs are rendered below: its field's path and its children field */
interface TreeDialogContextValue {
  path: Path
  childrenField: string
}

/**
 * Set around the hidden default input that hosts the tree items' edit dialogs. React context
 * reaches through the dialogs' portals, so their fields can tell which tree they belong to.
 */
export const TreeDialogContext = createContext<TreeDialogContextValue | null>(null)

/**
 * The plugin's `form.components.field`: in a tree item's dialog, hides the item's children field.
 * The tree already shows (and edits) the nested items, so a second list there is redundant.
 *
 * The field stays rendered, out of sight: a nested item's dialog opens through its parent's
 * children field, so without it, opening a nested item would show its parent's dialog instead.
 */
export function FormField(props: FieldProps): React.JSX.Element {
  const tree = useContext(TreeDialogContext)
  if (!tree) return props.renderDefault(props)

  if (isTreeChildrenPath(props.path, tree.path, tree.childrenField)) {
    return (
      // `inert` keeps its items out of the tab order; the nested dialogs are portals, outside it
      <div aria-hidden inert style={HIDDEN_STYLE}>
        {props.renderDefault(props)}
      </div>
    )
  }
  // Marks the dialog as a tree item's, for the styles below (`display: contents` adds no box)
  return (
    <div data-sortable-tree-field="" style={CONTENTS_STYLE}>
      {props.renderDefault(props)}
    </div>
  )
}

const CONTENTS_STYLE: React.CSSProperties = {display: 'contents'}

/**
 * The Studio's item dialog keeps its content at least `min(100vh - 200px, 500px)` tall, which
 * leaves most of the dialog empty for an item with a title and a link. In a tree item's dialog
 * (one with the plugin's field marker), the dialog fits its fields instead.
 */
const DIALOG_CSS = `
:is([data-testid='nested-object-dialog'], [data-testid='popover-dialog'])
  div[style*='min-height']:has([data-sortable-tree-field]) {
  min-height: 0 !important;
}
`

/** The styles for the tree items' dialogs (React hoists it to the head, once) */
export function TreeDialogStyles(): React.JSX.Element {
  return (
    <style href="sanity-plugin-sortable-tree-dialog" precedence="default">
      {DIALOG_CSS}
    </style>
  )
}

// Takes no space (absolutely positioned children don't get a grid cell, so no gap either)
const HIDDEN_STYLE: React.CSSProperties = {
  position: 'absolute',
  width: 1,
  height: 1,
  overflow: 'hidden',
  clipPath: 'inset(50%)',
  whiteSpace: 'nowrap',
  pointerEvents: 'none',
}

/**
 * Whether a path is an item's children field in the tree at `treePath`:
 * `[...treePath, {_key}, (childrenField, {_key})*, childrenField]`
 */
export function isTreeChildrenPath(path: Path, treePath: Path, childrenField: string): boolean {
  if (path.length < treePath.length + 2 || (path.length - treePath.length) % 2 !== 0) return false
  if (!treePath.every((segment, index) => samePathSegment(segment, path[index]))) return false

  for (let index = treePath.length; index < path.length; index += 2) {
    if (!isKeySegment(path[index]) || path[index + 1] !== childrenField) return false
  }
  return true
}

function isKeySegment(segment: unknown): boolean {
  return isRecord(segment) && typeof segment._key === 'string'
}

function samePathSegment(a: unknown, b: unknown): boolean {
  if (isRecord(a) && isRecord(b)) return a._key === b._key
  return a === b
}
