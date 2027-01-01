import {DragDropProvider} from '@dnd-kit/react'
import {Box, Card, Grid, Stack, Text} from '@sanity/ui'
import {useToast} from '@sanity/ui/toast'
import {randomKey} from '@sanity/util/content'
import {toString as pathToString} from '@sanity/util/paths'
import React, {useCallback, useLayoutEffect, useMemo, useRef, useState} from 'react'
import {
  type ArrayOfObjectsInputProps,
  type ArrayOfObjectsItemMember,
  type FieldMember,
  type FormDocumentValue,
  type FormPatch,
  getPublishedId,
  insert,
  type Path,
  type SchemaType,
  set,
  setIfMissing,
  unset,
  useCopyPaste,
  useCurrentUser,
  useDataset,
  useFormValue,
  useGetFormValue,
  useProjectId,
  useWorkspace,
} from 'sanity'
import {useTranslation} from 'sanity/i18n'

import {
  getCollapsedLists,
  getCollapseLimit,
  getParentId,
  getWorkspaceCollapseLimit,
  listKey,
  ROOT_LIST,
  withoutHidden,
} from './collapse-lists'
import {CollapsibleSubtree} from './collapsible-subtree'
import {sortableTreeLocaleNamespace} from './i18n'
import {ItemsToggle} from './items-toggle'
import {type RenderCallbacks} from './member-preview'
import {NewTreeItem} from './new-tree-item'
import type {SortableTreeArrayOptions} from './options'
import {
  getAppendPatches,
  getArrayAt,
  getChildrenPath,
  getRemovePatches,
  type PatchInput,
  prefixItemPatches,
} from './patches'
import {
  canArrayContainType,
  getAddableTypes,
  getArrayMemberType,
  getChildMembers,
  getChildrenArrayType,
  getFieldMember,
  isItemMember,
  isReferenceType,
} from './schema-types'
import {TreeItem} from './tree-item'
import type {FlattenedItem, Item} from './types'
import {useCanHover} from './use-can-hover'
import {getStorageKey, useCollapsedItems} from './use-collapsed-items'
import {useRowWindowing} from './use-row-windowing'
import {useTreeDrag} from './use-tree-drag'
import {
  DEFAULT_CHILDREN_FIELD,
  flattenTree,
  getChildItems,
  getFocusItemIds,
  getTreeItemId,
  isRecord,
  isTreeItem,
  regenerateKeys,
  walkTree,
} from './utils'

interface Props {
  items: Item[]
  indentation?: number
  /** Called with patches relative to the root array */
  onPatch: (patches: FormPatch[]) => void
  /**
   * Called with the path of an item to open, and the path of its first field to focus (both
   * relative to the root array)
   */
  onItemOpen?: (path: Path, focusPath: Path | undefined, rowId: string) => void
  maxDepth?: number
  /** The field holding each item's nested items */
  childrenField?: string
  /** When true, no items can be added, moved or removed */
  readOnly?: boolean
  props: ArrayOfObjectsInputProps
}

type TreeNodePosition = Pick<FlattenedItem, 'id' | 'parentId' | 'depth' | 'index' | 'collapsed'>

interface TreeRenderNode extends TreeNodePosition {
  children: TreeRenderNode[]
}

const ROW_STYLE: React.CSSProperties = {listStyle: 'none'}

/** Trees with more rows than this only mount the rows near the viewport (see useRowWindowing) */
const WINDOWING_THRESHOLD = 150

// Row geometry, for placeholder heights of rows that haven't been on screen yet
const ROW_HEIGHT = 43
const ROW_GAP = 4
/** A nested list's "Add item" button, or its "Show all N items" toggle */
const LIST_ROW_HEIGHT = 33

/** Whether `children` holds data the tree skips: not an array, items without keys, or repeated keys */
function hasUnshowableChildren(children: unknown): boolean {
  if (children === undefined || children === null) return false
  if (!Array.isArray(children)) return true

  const keys = new Set<string>()
  for (const child of children) {
    if (!isTreeItem(child) || keys.has(child._key)) return true
    keys.add(child._key)
  }
  return false
}

function buildRenderTree(flattenedItems: FlattenedItem[]): TreeRenderNode[] {
  const rootChildren: TreeRenderNode[] = []
  const nodes = new Map<string, TreeRenderNode>()

  for (const {id, parentId, depth, index, collapsed} of flattenedItems) {
    nodes.set(id, {id, parentId, depth, index, collapsed, children: []})
  }

  for (const item of flattenedItems) {
    const node = nodes.get(item.id)
    if (!node) continue

    if (item.parentId === null) rootChildren.push(node)
    else nodes.get(item.parentId)?.children.push(node)
  }

  return rootChildren
}

/** Where the user's expanded and collapsed items are remembered for this tree */
function useCollapseStorageKey(path: Path): string | undefined {
  const documentId = useFormValue(['_id'])
  const projectId = useProjectId()
  const dataset = useDataset()
  const user = useCurrentUser()

  return getStorageKey([
    projectId,
    dataset,
    user?.id,
    // The same for the draft, the published document and its versions
    typeof documentId === 'string' ? getPublishedId(documentId) : undefined,
    pathToString(path),
  ])
}

/** `options.focusField` for an item, as path segments (`'link.url'` → `['link', 'url']`) */
function resolveFocusField(
  option: SortableTreeArrayOptions['focusField'],
  member: ArrayOfObjectsItemMember,
): string[] | undefined {
  const value = isRecord(member.item.value) ? member.item.value : {}
  const field =
    typeof option === 'function' ? option({value, type: member.item.schemaType.name}) : option
  return field ? field.split('.').filter(Boolean) : undefined
}

/** Whether an item type declares the boolean `hidden` field that the row's eye button sets */
function hasHiddenField(schemaType: SchemaType): boolean {
  if (!('fields' in schemaType) || !Array.isArray(schemaType.fields)) return false
  return schemaType.fields.some(
    (field: unknown) =>
      isRecord(field) &&
      field.name === 'hidden' &&
      isRecord(field.type) &&
      field.type.jsonType === 'boolean',
  )
}

/** Whether an item is hidden with the row's eye button (`hidden: true`) */
function isHiddenItem(value: unknown): boolean {
  return isRecord(value) && value.hidden === true
}

function isFormDocumentValue(value: unknown): value is FormDocumentValue {
  return isRecord(value) && typeof value._id === 'string' && typeof value._type === 'string'
}

/** A ref holding the latest `value`, for event handlers that must stay the same between renders */
function useLatest<T>(value: T): React.RefObject<T> {
  const ref = useRef(value)
  useLayoutEffect(() => {
    ref.current = value
  })
  return ref
}

export function Tree({
  items,
  props,
  indentation = 50,
  onPatch,
  onItemOpen,
  maxDepth = 3,
  childrenField = DEFAULT_CHILDREN_FIELD,
  readOnly = false,
}: Props): React.JSX.Element {
  // A reference that was just added: its row focuses the reference search, like the Studio's array
  const [addedReferenceId, setAddedReferenceId] = useState<string | null>(null)
  const toast = useToast()
  const canHover = useCanHover()
  const {t} = useTranslation(sortableTreeLocaleNamespace)
  const {
    focusPath,
    members,
    path,
    renderAnnotation,
    renderBlock,
    renderField,
    renderInlineBlock,
    renderInput,
    renderItem,
    renderPreview,
    resolveInitialValue,
    schemaType,
    validation,
  } = props
  // Sanity's own array options apply to the whole tree
  const sortable = schemaType.options?.sortable !== false
  const disabledActions = schemaType.options?.disableActions
  const addDisabled = disabledActions?.includes('add') ?? false
  const removeDisabled = disabledActions?.includes('remove') ?? false
  // The eye button that hides and shows items: on unless the field turns it off
  const visibilityToggle = schemaType.options?.visibilityToggle !== false
  const copyDisabled = disabledActions?.includes('copy') ?? false
  const duplicateDisabled = disabledActions?.includes('duplicate') ?? false
  const insertBeforeDisabled = disabledActions?.includes('addBefore') ?? false
  const insertAfterDisabled = disabledActions?.includes('addAfter') ?? false
  // The row menu's "Add item before" and "Add item after", without the ones `disableActions` lists
  const insertPositions = useMemo(
    () =>
      (['before', 'after'] as const).filter((position) =>
        position === 'before' ? !insertBeforeDisabled : !insertAfterDisabled,
      ),
    [insertAfterDisabled, insertBeforeDisabled],
  )
  const {onCopy} = useCopyPaste()
  const getFormValue = useGetFormValue()
  const renderCallbacks = useMemo<RenderCallbacks>(
    () => ({
      renderAnnotation,
      renderBlock,
      renderField,
      renderInlineBlock,
      renderInput,
      renderItem,
      renderPreview,
    }),
    [
      renderAnnotation,
      renderBlock,
      renderField,
      renderInlineBlock,
      renderInput,
      renderItem,
      renderPreview,
    ],
  )

  // Every item's form member, by tree id. At any depth: items nested deeper than `maxDepth`
  // (e.g. written through the API) still show, so they can be moved up or removed.
  const memberById = useMemo(() => {
    const next = new Map<string, ArrayOfObjectsItemMember>()
    const visit = (list: ArrayOfObjectsItemMember[], parentId: string | null) => {
      for (const member of list) {
        const id = getTreeItemId(parentId, member.key)
        next.set(id, member)
        visit(getChildMembers(member, childrenField), id)
      }
    }
    visit(members.filter(isItemMember), null)
    return next
  }, [childrenField, members])

  /** The array type of a list: the tree's field for the root, an item's nested list otherwise */
  const getListType = useCallback(
    (parentId: string | null) =>
      parentId === null
        ? schemaType
        : getChildrenArrayType(memberById.get(parentId)?.item.schemaType, childrenField),
    [childrenField, memberById, schemaType],
  )

  const {
    collapsedKeys,
    toggle: toggleCollapsed,
    expand,
    forget,
  } = useCollapsedItems({items, childrenField, focusPath, storageKey: useCollapseStorageKey(path)})

  // "Show all N items": every list (the root and each item's children) shows the first items up
  // to its limit, like the Studio's arrays. The array field's `options.collapseItemsAfter` (the
  // tree field for the root, the nested list's field otherwise) wins over the workspace's
  // `form.arrays.collapseItems`.
  const workspace = useWorkspace()
  const workspaceCollapseLimit = getWorkspaceCollapseLimit(workspace.form?.arrays?.collapseItems)
  const getListLimit = useCallback(
    (parentId: string | null) => getCollapseLimit(getListType(parentId), workspaceCollapseLimit),
    [getListType, workspaceCollapseLimit],
  )
  // Lists showing all their items (keys from `listKey`)
  const [expandedLists, setExpandedLists] = useState<ReadonlySet<string>>(() => new Set())
  const collapsedLists = useMemo(
    () => getCollapsedLists(items, getListLimit, expandedLists, childrenField),
    [childrenField, expandedLists, getListLimit, items],
  )
  const expandList = useCallback((key: string) => {
    setExpandedLists((current) => (current.has(key) ? current : new Set([...current, key])))
  }, [])
  const handleToggleList = useCallback((key: string) => {
    setExpandedLists((current) => {
      const next = new Set(current)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }, [])

  // The focused item and its parents (tree ids), from the Studio's focus path
  const focusedItemIds = useMemo(
    () => getFocusItemIds(focusPath, childrenField),
    [childrenField, focusPath],
  )
  // Show the lists the focus is hidden in (past their "Show all N items"). Adjusting state while
  // rendering, as React recommends for props.
  const [previousFocusedItemIds, setPreviousFocusedItemIds] = useState<string[] | null>(null)
  if (focusedItemIds !== previousFocusedItemIds) {
    setPreviousFocusedItemIds(focusedItemIds)
    const hiddenOnPath = focusedItemIds.filter((id) => collapsedLists.hidden.has(id))
    if (hiddenOnPath.length) {
      setExpandedLists(
        new Set([...expandedLists, ...hiddenOnPath.map((id) => listKey(getParentId(id)))]),
      )
    }
  }

  const treeMeta = useMemo(() => {
    const hasChildren = new Set<string>()
    // Items with nested data the tree can't show (and won't write to)
    const hasInvalidChildren = new Set<string>()
    const pathById = new Map<string, Path>()

    walkTree(
      items,
      (item, id, parentId) => {
        const parentPath = parentId === null ? null : (pathById.get(parentId) ?? null)
        pathById.set(id, [...getChildrenPath(parentPath, childrenField), {_key: item._key}])

        if (getChildItems(item, childrenField).length > 0) hasChildren.add(id)
        if (hasUnshowableChildren(item[childrenField])) hasInvalidChildren.add(id)
      },
      childrenField,
    )

    return {hasChildren, hasInvalidChildren, pathById}
  }, [childrenField, items])

  const canMoveItemToParent = useCallback(
    (item: FlattenedItem, parentId: string | null) => {
      const typeName =
        typeof item._type === 'string' ? item._type : memberById.get(item.id)?.item.schemaType.name
      return canArrayContainType(getListType(parentId), typeName)
    },
    [getListType, memberById],
  )

  // Only items whose schema type has a nested list can be dropped into: never references
  const canHaveChildren = useCallback(
    (item: FlattenedItem) =>
      getChildrenArrayType(memberById.get(item.id)?.item.schemaType, childrenField) !== undefined,
    [childrenField, memberById],
  )

  const canAddItemToParent = useCallback(
    (parentId: string | null) => {
      if (readOnly || addDisabled) return false

      if (parentId !== null) {
        const parent = memberById.get(parentId)?.item
        if (!parent || parent.readOnly) return false
        if (getFieldMember(parent.members, childrenField)?.field.readOnly) return false
      }

      return getAddableTypes(getListType(parentId)).length > 0
    },
    [addDisabled, childrenField, getListType, memberById, readOnly],
  )

  const baseDragItems = useMemo(
    () =>
      withoutHidden(flattenTree(items, collapsedKeys, true, childrenField), collapsedLists.hidden),
    [childrenField, collapsedKeys, collapsedLists, items],
  )
  const baseRenderItems = useMemo(
    () =>
      withoutHidden(flattenTree(items, collapsedKeys, false, childrenField), collapsedLists.hidden),
    [childrenField, collapsedKeys, collapsedLists, items],
  )

  // The tree's root element: windowing observes its rows, drag feedback animates them
  const containerRef = useRef<HTMLDivElement>(null)
  const getPath = useCallback((id: string) => treeMeta.pathById.get(id), [treeMeta])
  const drag = useTreeDrag({
    containerRef,
    items,
    dragItems: baseDragItems,
    childrenField,
    indentation,
    maxDepth,
    canHaveChildren,
    canMoveItemToParent,
    getPath,
    onPatch,
    onDropInto: expand,
    t,
  })
  const {projectedItems, dragSource, cancelProjection} = drag
  const activeDragItemId = dragSource?.item.id ?? null
  const dragItems = projectedItems ?? baseDragItems
  const renderItems = projectedItems ?? baseRenderItems
  const renderTree = useMemo(() => buildRenderTree(renderItems), [renderItems])
  const windowing = useRowWindowing(
    containerRef,
    renderItems.length > WINDOWING_THRESHOLD,
    baseRenderItems.map((item) => item.id),
  )
  const dragIndexById = useMemo(
    () => new Map(dragItems.map((item, index) => [item.id, index])),
    [dragItems],
  )
  const optimisticParentId = useMemo(() => {
    if (!activeDragItemId || !projectedItems) return null
    return projectedItems.find((item) => item.id === activeDragItemId)?.parentId ?? null
  }, [activeDragItemId, projectedItems])

  // The row handlers read what they need from here, so they stay the same between renders and
  // editing one item doesn't re-render every row
  const focusFieldOption = schemaType.options?.focusField
  const latest = useLatest({
    canAddItemToParent,
    focusFieldOption,
    childrenField,
    getFormValue,
    onCopy,
    path,
    getListLimit,
    getListType,
    items,
    memberById,
    onItemOpen,
    onPatch,
    resolveInitialValue,
    t,
    toast,
    treeMeta,
  })

  const handleCollapse = useCallback(
    (id: string) => {
      cancelProjection()
      toggleCollapsed(id)
    },
    [cancelProjection, toggleCollapsed],
  )

  /**
   * Adds an item of `typeName` to the list of `parentId`: last, or next to its item keyed `at.key`.
   * `item` (with its nested items) takes the place of a new empty item, for "Duplicate".
   */
  const insertItem = useCallback(
    (
      parentId: string | null,
      typeName?: string,
      at?: {position: 'before' | 'after'; key: string},
      item?: Item,
    ) => {
      const current = latest.current
      cancelProjection()

      if (!current.canAddItemToParent(parentId)) return

      const itemType = getArrayMemberType(current.getListType(parentId), item?._type ?? typeName)
      const parentPath = parentId === null ? null : current.treeMeta.pathById.get(parentId)
      if (!itemType || parentPath === undefined) return

      const childrenPath = getChildrenPath(parentPath, current.childrenField)
      const newItem: Item = item ?? {_key: randomKey(12), _type: itemType.name}
      const key = newItem._key
      const itemPath: Path = [...childrenPath, {_key: key}]

      current.onPatch(
        at
          ? [
              ...(childrenPath.length ? [setIfMissing([], childrenPath)] : []),
              insert([newItem], at.position, [...childrenPath, {_key: at.key}]),
            ]
          : getAppendPatches(newItem, childrenPath),
      )
      // The new item may land past the list's "Show all N items": show the whole list, like the
      // Studio's arrays do for a new item
      if (getArrayAt(current.items, childrenPath).length + 1 > current.getListLimit(parentId)) {
        expandList(listKey(parentId))
      }
      // A new (empty) reference shows its search; a duplicate already points to a document
      setAddedReferenceId(!item && isReferenceType(itemType) ? getTreeItemId(parentId, key) : null)
      if (parentId !== null) expand(parentId)
      // A duplicate keeps its values: no initial value to fill in
      if (item) return

      // Like the Studio's own array input: insert right away, then fill in the schema's
      // initial value. `setIfMissing` keeps anything the user typed in the meantime.
      const applyInitialValue = async () => {
        try {
          const initialValue: unknown = await current.resolveInitialValue(itemType, {})
          const fields = Object.entries(isRecord(initialValue) ? initialValue : {}).filter(
            ([name, value]) => name !== '_key' && name !== '_type' && value !== undefined,
          )

          if (fields.length) {
            current.onPatch(fields.map(([name, value]) => setIfMissing(value, [...itemPath, name])))
          }
        } catch (error) {
          current.toast.push({
            status: 'error',
            title: current.t('initial-value-error.title'),
            description: error instanceof Error ? error.message : String(error),
          })
        }
      }
      void applyInitialValue()
    },
    [cancelProjection, expand, expandList, latest],
  )

  const handleAddItem = useCallback(
    (parentId: string | null, typeName?: string) => insertItem(parentId, typeName),
    [insertItem],
  )

  /** The item at a tree id, and its key, in its parent's list */
  const getItem = useCallback(
    (id: string): Item | undefined => {
      const current = latest.current
      const itemPath = current.treeMeta.pathById.get(id)
      const keySegment = itemPath?.[itemPath.length - 1]
      if (!itemPath || !isRecord(keySegment) || typeof keySegment._key !== 'string')
        return undefined
      const key = keySegment._key
      return getArrayAt(current.items, itemPath.slice(0, -1)).find((item) => item._key === key)
    },
    [latest],
  )

  // The row menu's "Add item before" and "Add item after": a sibling in the item's own list
  const handleInsert = useCallback(
    (id: string, position: 'before' | 'after', typeName?: string) => {
      const item = getItem(id)
      if (item) insertItem(getParentId(id), typeName, {position, key: item._key})
    },
    [getItem, insertItem],
  )

  // "Duplicate": a copy of the item and everything nested in it, with new keys, right after it
  const handleDuplicate = useCallback(
    (id: string) => {
      const item = getItem(id)
      if (item) {
        insertItem(
          getParentId(id),
          undefined,
          {position: 'after', key: item._key},
          regenerateKeys(item),
        )
      }
    },
    [getItem, insertItem],
  )

  // "Copy": the item (with its nested items) to the Studio's clipboard, like its arrays' items, to
  // paste with the field's "Paste" action
  const handleCopy = useCallback(
    (id: string) => {
      const current = latest.current
      const itemPath = current.treeMeta.pathById.get(id)
      if (!itemPath) return
      const documentValue = current.getFormValue([])
      if (!isFormDocumentValue(documentValue)) return
      void current.onCopy([...current.path, ...itemPath], documentValue, {
        context: {source: 'arrayItem'},
        patchType: 'append',
      })
    },
    [latest],
  )

  // The eye button: `hidden: true` hides the item, and showing it again removes `hidden`
  const handleToggleHidden = useCallback(
    (id: string) => {
      const current = latest.current
      const itemPath = current.treeMeta.pathById.get(id)
      if (!itemPath) return
      const hidden = isHiddenItem(current.memberById.get(id)?.item.value)
      current.onPatch([
        hidden ? unset([...itemPath, 'hidden']) : set(true, [...itemPath, 'hidden']),
      ])
    },
    [latest],
  )

  const handleItemOpen = useCallback(
    (id: string) => {
      const current = latest.current
      const itemPath = current.treeMeta.pathById.get(id)
      if (!current.onItemOpen || !itemPath) return

      // Focus `options.focusField` when the item has it, else its first field (fieldsets and
      // groups aren't fields)
      const member = current.memberById.get(id)
      const fields = member?.item.members.filter(
        (fieldMember): fieldMember is FieldMember => fieldMember.kind === 'field',
      )
      const focusField = member && resolveFocusField(current.focusFieldOption, member)
      const focusPath =
        focusField && fields?.some((field) => field.name === focusField[0])
          ? focusField
          : fields?.[0]
            ? [fields[0].name]
            : undefined

      current.onItemOpen(itemPath, focusPath ? [...itemPath, ...focusPath] : undefined, id)
    },
    [latest],
  )

  const handleItemPatch = useCallback(
    (id: string, patches: PatchInput) => {
      const current = latest.current
      const itemPath = current.treeMeta.pathById.get(id)
      if (itemPath) current.onPatch(prefixItemPatches(patches, itemPath))
    },
    [latest],
  )

  const handleRemove = useCallback(
    (id: string) => {
      const current = latest.current
      cancelProjection()

      const itemPath = current.treeMeta.pathById.get(id)
      if (!itemPath) return

      forget(id)
      current.onPatch(getRemovePatches(itemPath))
    },
    [cancelProjection, forget, latest],
  )

  /** Whether an item's nested list starts with its own "Add item" button */
  const hasAddRow = (node: TreeNodePosition) =>
    node.depth < maxDepth - 1 && canAddItemToParent(node.id)

  /** Estimated height of a row with its (expanded) subtree, before it's been on screen */
  const estimateHeight = (node: TreeRenderNode): number => {
    if (!node.children.length || collapsedKeys.has(node.id)) return ROW_HEIGHT

    const listRows = (hasAddRow(node) ? 1 : 0) + (collapsedLists.collapsible.has(node.id) ? 1 : 0)
    const children = node.children.reduce((sum, child) => sum + estimateHeight(child) + ROW_GAP, 0)
    // The subtree's top margin takes the place of the gap after its last row
    return ROW_HEIGHT + listRows * (LIST_ROW_HEIGHT + ROW_GAP) + children
  }

  function renderTreeNode(
    node: TreeRenderNode,
    disabled = false,
    insideHidden = false,
  ): React.ReactNode {
    const member = memberById.get(node.id)
    const hidden = isHiddenItem(member?.item.value)
    // Only item types that declare a `hidden` field (usually hidden itself) get the eye, so
    // hiding never writes a field the schema doesn't know. References have no fields of their own.
    const canToggleHidden =
      visibilityToggle &&
      !readOnly &&
      member !== undefined &&
      hasHiddenField(member.item.schemaType)
    const nestable = getChildrenArrayType(member?.item.schemaType, childrenField) !== undefined
    const hasChildren = nestable && (treeMeta.hasChildren.has(node.id) || node.children.length > 0)
    const isCollapsed = collapsedKeys.has(node.id)
    const isOptimisticParent = optimisticParentId === node.id && node.children.length > 0
    const isDraggingTree = activeDragItemId === node.id && (dragSource?.children.length ?? 0) > 0
    // The dragged row and the focused row (and the rows containing them) always stay mounted
    const isDragPath =
      activeDragItemId !== null &&
      (activeDragItemId === node.id || activeDragItemId.startsWith(`${node.id}/`))
    const isFocusPath = focusedItemIds.includes(node.id)

    if (!windowing.isVisible(node.id) && !isDragPath && !isFocusPath) {
      return (
        <li key={`item-${node.id}`} data-tree-id={node.id} style={ROW_STYLE}>
          <div aria-hidden style={{height: windowing.heightOf(node.id) ?? estimateHeight(node)}} />
        </li>
      )
    }

    return (
      <li key={`item-${node.id}`} data-tree-id={node.id} style={ROW_STYLE}>
        {member && (
          <TreeItem
            item={{...node, collapsed: isCollapsed}}
            member={member}
            index={dragIndexById.get(node.id) ?? node.index}
            disabled={disabled || !dragIndexById.has(node.id)}
            hasChildren={hasChildren}
            childrenField={childrenField}
            onCollapse={handleCollapse}
            onItemOpen={onItemOpen ? handleItemOpen : undefined}
            onItemPatch={handleItemPatch}
            autoFocusSearch={addedReferenceId === node.id}
            onRemove={removeDisabled ? undefined : handleRemove}
            onCopy={copyDisabled ? undefined : handleCopy}
            onDuplicate={
              duplicateDisabled || !canAddItemToParent(node.parentId) ? undefined : handleDuplicate
            }
            onInsert={
              insertPositions.length && canAddItemToParent(node.parentId) ? handleInsert : undefined
            }
            insertPositions={insertPositions}
            siblingTypes={getAddableTypes(getListType(node.parentId))}
            sortable={sortable}
            canHover={canHover}
            callbacks={renderCallbacks}
            // "Add nested item" in the row's menu: for any item that can still have nested items
            onAddChild={nestable && hasAddRow(node) ? handleAddItem : undefined}
            childTypes={getAddableTypes(getListType(node.id))}
            onToggleHidden={canToggleHidden ? handleToggleHidden : undefined}
            hidden={hidden}
            insideHidden={insideHidden}
          />
        )}
        {treeMeta.hasInvalidChildren.has(node.id) && !isDraggingTree && (
          <Box style={{marginTop: '0.25rem', marginLeft: indentation}}>
            <Card tone="caution" padding={2} radius={2} border>
              <Text size={1}>{t('invalid-children')}</Text>
            </Card>
          </Box>
        )}
        {hasChildren && !isDraggingTree && (
          <CollapsibleSubtree open={!isCollapsed || isOptimisticParent}>
            {(subtreeDisabled) => (
              <Grid
                gap={1}
                as="ul"
                style={{
                  listStyle: 'none',
                  marginTop: '0.25rem',
                  marginLeft: indentation,
                  padding: 0,
                }}
              >
                {/* First in the list, like Shopify's "Add block" in its theme editor's tree */}
                {hasAddRow(node) && (
                  <li key={`add-${node.id}`} style={ROW_STYLE}>
                    <NewTreeItem
                      inline
                      addItem={handleAddItem}
                      disabled={disabled || subtreeDisabled}
                      parentId={node.id}
                      types={getAddableTypes(getListType(node.id))}
                    />
                  </li>
                )}
                {node.children.map((child) =>
                  renderTreeNode(child, disabled || subtreeDisabled, insideHidden || hidden),
                )}
                {collapsedLists.collapsible.has(node.id) && (
                  <li key={`toggle-${node.id}`} style={ROW_STYLE}>
                    <ItemsToggle
                      list={node.id}
                      count={collapsedLists.collapsible.get(node.id) ?? 0}
                      expanded={expandedLists.has(node.id)}
                      onToggle={handleToggleList}
                    />
                  </li>
                )}
              </Grid>
            )}
          </CollapsibleSubtree>
        )}
      </li>
    )
  }

  const isEmptyWithError =
    !renderTree.length && validation.some((marker) => marker.level === 'error')

  return (
    <DragDropProvider {...drag.providerProps}>
      <Stack gap={2}>
        <Card
          ref={containerRef}
          border
          padding={1}
          radius={2}
          // An empty list has no rows to show its own errors on (e.g. a required field)
          tone={isEmptyWithError ? 'critical' : undefined}
        >
          <Grid gap={1} as="ul" style={{listStyle: 'none', margin: 0, padding: 0}}>
            {renderTree.length ? (
              renderTree.map((node) => renderTreeNode(node))
            ) : (
              // Like the Studio's own empty array
              <Box as="li" padding={2}>
                <Text align="center" size={1} muted>
                  {t('no-items')}
                </Text>
              </Box>
            )}

            {collapsedLists.collapsible.has(ROOT_LIST) && (
              <li style={ROW_STYLE}>
                <ItemsToggle
                  list={ROOT_LIST}
                  count={collapsedLists.collapsible.get(ROOT_LIST) ?? 0}
                  expanded={expandedLists.has(ROOT_LIST)}
                  onToggle={handleToggleList}
                />
              </li>
            )}
          </Grid>
        </Card>
        {/* Below the card, like the Studio's own array input */}
        {!addDisabled && (
          <NewTreeItem
            addItem={handleAddItem}
            disabled={!canAddItemToParent(null)}
            types={getAddableTypes(schemaType)}
          />
        )}
      </Stack>
    </DragDropProvider>
  )
}
