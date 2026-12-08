import type {PluginConstructor} from '@dnd-kit/abstract'
import {useSortable} from '@dnd-kit/react/sortable'
import {ChevronDownIcon} from '@sanity/icons/ChevronDown'
import {ChevronRightIcon} from '@sanity/icons/ChevronRight'
import {DragHandleIcon} from '@sanity/icons/DragHandle'
import {EditIcon} from '@sanity/icons/Edit'
import {ErrorOutlineIcon} from '@sanity/icons/ErrorOutline'
import {TrashIcon} from '@sanity/icons/Trash'
import {WarningOutlineIcon} from '@sanity/icons/WarningOutline'
import {Box, Button, Card, Flex, Stack, Text} from '@sanity/ui'
import {Tooltip} from '@sanity/ui/tooltip'
import type React from 'react'
import {memo, useCallback, useMemo, useState} from 'react'
import {
  type ArrayOfObjectsItemMember,
  DefaultPreview,
  type FormPatch,
  type SchemaType,
  set,
  unset,
  usePerspective,
} from 'sanity'
// No public equivalent that keeps the draft/published/version status of the Studio's search results
import {SearchResultItemPreview} from 'sanity/_dangerously_use_private_internals_that_do_not_follow_semver/lazy'
import {useTranslation} from 'sanity/i18n'

import {sortableTreeLocaleNamespace} from './i18n'
import {MemberPreview, type RenderCallbacks} from './member-preview'
import {AddChildButton} from './new-tree-item'
import type {PatchInput} from './patches'
import {ReferenceLinkButton} from './reference-link'
import {
  ReferenceSearch,
  type ReferenceTarget,
  ROW_PREVIEW_HEIGHT,
  useReferencedType,
} from './reference-search'
import {type AddableType, getReferenceTargets, isReferenceType} from './schema-types'
import type {FlattenedItem} from './types'
import {collectValidation} from './validation'

export interface Props {
  item: Pick<FlattenedItem, 'id' | 'collapsed' | 'depth' | 'parentId'>
  member: ArrayOfObjectsItemMember
  /** Render callbacks for the item's preview */
  callbacks: RenderCallbacks
  index: number
  disabled?: boolean
  onRemove?: (id: string) => void
  onCollapse?: (id: string) => void
  hasChildren?: boolean
  /** The field holding nested items (their validation shows on their own rows) */
  childrenField: string
  onItemOpen?: (id: string) => void
  /** Focus the reference search once it shows (for a reference that was just added) */
  autoFocusSearch?: boolean
  /** Applies patches from the row's reference search (relative to the item) */
  onItemPatch?: (id: string, patches: PatchInput) => void
  /** Whether the pointer can hover (false on touch screens): measured once for the whole tree */
  canHover?: boolean
  /** False hides the drag handle (`options.sortable: false`) */
  sortable?: boolean
  /**
   * Adds a first nested item (with the type picked from `childTypes` when there are several): for
   * items without children, whose nested list (and its "Add item" button) doesn't show yet
   */
  onAddChild?: (id: string, typeName?: string) => void
  childTypes?: AddableType[]
}

const SORTABLE_PLUGINS: PluginConstructor[] = []
const NO_TYPES: AddableType[] = []
const NO_TARGETS: SchemaType[] = []
// The preview button's content box: its height less its padding (4px each side)
const UNAVAILABLE_STYLE: React.CSSProperties = {minWidth: 0, minHeight: ROW_PREVIEW_HEIGHT - 8}
const PLACEHOLDER_STYLE: React.CSSProperties = {
  minWidth: 0,
  height: ROW_PREVIEW_HEIGHT - 8,
  overflow: 'hidden',
}

const config = {
  alignment: {
    x: 'start',
    y: 'center',
  },
  // The tree slides rows out of the way itself (useDragFlip): dnd-kit's transition only follows
  // index changes, and misses rows that move when the dragged row enters or leaves a nested list
  transition: null,
  // React owns the projected order, so dnd-kit's sortable plugins stay off: the optimistic DOM
  // reorder janks when rows move between nested subtree containers, and the tree moves keyboard
  // drags itself (one position per arrow key, see Tree's onDragMove).
  plugins: SORTABLE_PLUGINS,
} as const

// Sanity UI draws the card's border with this custom property: hide it unless the row is hovered
const HIDDEN_BORDER_STYLE: React.CSSProperties = Object.fromEntries([
  ['--card-border-color', 'transparent'],
])

// The dragged row itself is lifted (dnd-kit's Feedback plugin moves it with the pointer), with the
// border and shadow of the Studio's lifted array item
// (sanity/src/core/form/inputs/arrays/layouts/RowLayout.tsx, `.moving &`)
const LIFTED_STYLE: React.CSSProperties = Object.fromEntries([
  ['--card-border-color', 'var(--card-shadow-umbra-color)'],
  [
    'boxShadow',
    [
      '0 0 0 0',
      '0 8px 17px 2px var(--card-shadow-umbra-color)',
      '0 3px 14px 2px var(--card-shadow-penumbra-color)',
      '0 5px 5px -3px var(--card-shadow-ambient-color)',
    ].join(', '),
  ],
])

function TreeItemComponent({
  item,
  member,
  index,
  disabled = false,
  hasChildren,
  childrenField,
  onRemove,
  onCollapse,
  onItemOpen,
  onItemPatch,
  autoFocusSearch = false,
  callbacks,
  sortable = true,
  canHover = true,
  onAddChild,
  childTypes = NO_TYPES,
}: Props) {
  const {id, collapsed, depth, parentId} = item
  const {t} = useTranslation(sortableTreeLocaleNamespace)
  // Hover is local to the row, so moving the mouse doesn't re-render the whole tree
  const [isHovering, setHovering] = useState(false)
  // Keyboard users reach Edit and Remove by tabbing into the row; touch screens can't hover
  const [hasFocus, setHasFocus] = useState(false)
  const readOnly = member.item.readOnly === true
  const {ref, handleRef, isDragging} = useSortable({
    ...config,
    id,
    index,
    disabled: disabled || readOnly || !sortable,
    data: {
      depth,
      parentId,
    },
  })

  // Read-only items can't be moved, removed or changed, but still open (to read their fields)
  const isDisabled = disabled || readOnly
  const showActions = !isDisabled && (isHovering || hasFocus || !canHover)
  // Errors and warnings in the item's fields; a collapsed item also shows its hidden children's
  const validation = useMemo(
    () => collectValidation(member.item, collapsed, childrenField),
    [member, collapsed, childrenField],
  )
  const errors = validation.filter((marker) => marker.level === 'error')
  const warnings = validation.filter((marker) => marker.level === 'warning')
  const shownMarkers = errors.length ? errors : warnings
  // References are edited in the row itself, with the reference search (no dialog)
  const isReference = isReferenceType(member.item.schemaType)
  const referenceId = isReference ? getReferenceId(member.item.value) : undefined
  const referenceTargets = useMemo(
    () => (isReference ? getReferenceTargets(member.item.schemaType) : NO_TARGETS),
    [isReference, member.item.schemaType],
  )
  const referencedType = useReferencedType(referenceId, referenceTargets)
  const referencedSchemaType = referenceTargets.find((type) => type.name === referencedType)
  const perspective = usePerspective()
  // Replacing a picked reference: the row shows the search until one is picked or it's left
  const [replacing, setReplacing] = useState(false)
  const searching = isReference && (!referenceId || replacing)
  // Leaving the search of a reference that was just added, without picking, removes it again (like
  // the Studio's array input does with an empty new item)
  // The search unmounts with focus in it, without a blur event for the row: reset its focus state
  const handleSearchDone = useCallback(() => {
    setReplacing(false)
    setHasFocus(false)
    if (!referenceId && autoFocusSearch) onRemove?.(id)
  }, [autoFocusSearch, id, onRemove, referenceId])
  const handlePick = useCallback(
    (target: ReferenceTarget) => {
      setReplacing(false)
      setHasFocus(false)
      onItemPatch?.(id, getReferencePatches(target, member.item.schemaType))
    },
    [id, member.item.schemaType, onItemPatch],
  )
  // References open their search in the row; other items open in the Studio's dialog
  const handleOpen = useCallback(() => {
    if (!isReference) onItemOpen?.(id)
    else if (!readOnly) setReplacing(true)
  }, [id, isReference, onItemOpen, readOnly])

  const rowContent = (
    <Flex align="center" justify="space-between" style={{width: '100%'}}>
      {referenceId && referencedType === null ? (
        // As tall as a preview, so the row is the same size as the others
        <Flex align="center" style={UNAVAILABLE_STYLE}>
          <Text muted size={1} textOverflow="ellipsis">
            {t('reference.unavailable')}
          </Text>
        </Flex>
      ) : referenceId ? (
        <Box flex={1} style={{marginLeft: -8, minWidth: 0}}>
          {referencedType && referencedSchemaType ? (
            <SearchResultItemPreview
              documentId={referenceId}
              documentType={referencedType}
              layout="compact"
              perspective={perspective.perspectiveStack}
              schemaType={referencedSchemaType}
              showBadge={false}
            />
          ) : (
            // Kept to a compact preview's height, so the row doesn't grow while the type loads
            <Flex align="center" style={PLACEHOLDER_STYLE}>
              <DefaultPreview isPlaceholder subtitle="" />
            </Flex>
          )}
        </Box>
      ) : (
        <Box style={{marginLeft: -8, minWidth: 0}}>
          <MemberPreview member={member} callbacks={callbacks} />
        </Box>
      )}
    </Flex>
  )

  return (
    <div ref={ref}>
      <Card
        padding={1}
        radius={2}
        border
        // Like the Studio's array items: invalid rows take the critical (or caution) tone
        tone={errors.length ? 'critical' : warnings.length ? 'caution' : 'default'}
        style={isDragging ? LIFTED_STYLE : isHovering ? undefined : HIDDEN_BORDER_STYLE}
        shadow={0}
        // Only the row itself: React also sends these for portals rendered inside it (the reference
        // search's popover), which can close under the pointer without a mouseleave
        onMouseEnter={(event) => {
          if (event.target instanceof Node && event.currentTarget.contains(event.target)) {
            setHovering(true)
          }
        }}
        onMouseLeave={() => setHovering(false)}
        // Only keyboard focus: a mouse click also focuses the button it lands on
        onFocus={(event) => setHasFocus(event.target.matches(':focus-visible'))}
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) setHasFocus(false)
        }}
      >
        <Flex gap={1} style={{width: '100%'}} align="center">
          {sortable && (
            <Tooltip
              content={
                <Text muted size={1}>
                  {t('drag-to-reorder')}
                </Text>
              }
              animate
              // No tooltip mid-drag: it would follow the moving handle on every frame
              disabled={isDragging}
              fallbackPlacements={['right', 'left']}
              placement="top"
              portal
            >
              <Button
                aria-label={t('drag-to-reorder')}
                disabled={isDisabled}
                ref={handleRef}
                paddingX={2}
                mode="bleed"
                icon={DragHandleIcon}
                // Pressed while its row is dragged, like the Studio's drag handle
                selected={isDragging}
                style={{pointerEvents: isDisabled ? 'none' : 'auto', cursor: 'all-scroll'}}
              />
            </Tooltip>
          )}
          {hasChildren && onCollapse && (
            <Tooltip
              content={
                <Text muted size={1}>
                  {collapsed ? t('expand') : t('collapse')}
                </Text>
              }
              animate
              fallbackPlacements={['right', 'left']}
              placement="top"
              portal
            >
              <Button
                aria-expanded={!collapsed}
                aria-label={collapsed ? t('expand') : t('collapse')}
                disabled={disabled}
                mode="bleed"
                paddingX={2}
                icon={collapsed ? ChevronRightIcon : ChevronDownIcon}
                onClick={() => onCollapse(id)}
              />
            </Tooltip>
          )}
          {searching && !isDisabled ? (
            <ReferenceSearch
              to={referenceTargets}
              options={member.item.schemaType.options}
              path={member.item.path}
              autoFocus={replacing || autoFocusSearch}
              onPick={handlePick}
              onDone={handleSearchDone}
            />
          ) : // A picked reference sits in the row like any other item, showing the referenced
          // document's preview with its status, like the color select plugin's preset reference
          referenceId && referencedType && referencedSchemaType ? (
            // Opens the referenced document in a pane, selected while it's open
            <ReferenceLinkButton
              documentId={referenceId}
              documentType={referencedType}
              path={member.item.path}
              disabled={disabled}
              // Outside the structure tool, a read-only reference has nothing to open
              onClick={readOnly ? undefined : handleOpen}
            >
              {rowContent}
            </ReferenceLinkButton>
          ) : (
            <Button
              // A read-only item still opens its dialog; a read-only reference has nothing to open
              disabled={disabled || (readOnly && isReference)}
              style={{minHeight: 32}}
              width="fill"
              mode="bleed"
              padding={1}
              paddingX={2}
              onClick={handleOpen}
            >
              {rowContent}
            </Button>
          )}
          {shownMarkers.length > 0 && (
            <Tooltip
              content={
                <Stack gap={3} padding={1}>
                  {shownMarkers.slice(0, 5).map((marker) => (
                    <Flex
                      key={`${marker.message}-${JSON.stringify(marker.path)}`}
                      align="center"
                      gap={2}
                    >
                      <Card tone={marker.level === 'error' ? 'critical' : 'caution'}>
                        <Text size={1}>
                          {marker.level === 'error' ? <ErrorOutlineIcon /> : <WarningOutlineIcon />}
                        </Text>
                      </Card>
                      <Text size={1}>{marker.message}</Text>
                    </Flex>
                  ))}
                </Stack>
              }
              animate
              fallbackPlacements={['right', 'left']}
              placement="top"
              portal
            >
              <Button
                aria-label={
                  errors.length
                    ? t('validation.errors', {count: errors.length})
                    : t('validation.warnings', {count: warnings.length})
                }
                icon={errors.length ? ErrorOutlineIcon : WarningOutlineIcon}
                mode="bleed"
                padding={2}
                tone={errors.length ? 'critical' : 'caution'}
                // Opens the item's dialog, where the fields with errors are. A reference has no
                // dialog: the icon only shows its tooltip (its replace search is the pencil).
                onClick={isReference ? undefined : handleOpen}
              />
            </Tooltip>
          )}
          {showActions && !searching && (
            <Tooltip
              content={
                <Text muted size={1}>
                  {isReference ? t('reference.replace') : t('edit')}
                </Text>
              }
              animate
              fallbackPlacements={['right', 'left']}
              placement="top"
              portal
            >
              <Button
                aria-label={isReference ? t('reference.replace') : t('edit')}
                onClick={handleOpen}
                icon={EditIcon}
                mode="bleed"
                padding={2}
              />
            </Tooltip>
          )}
          {onRemove && showActions && (
            <Tooltip
              content={
                <Text muted size={1}>
                  {t('remove')}
                </Text>
              }
              animate
              fallbackPlacements={['right', 'left']}
              placement="top"
              portal
            >
              <Button
                aria-label={t('remove')}
                mode="bleed"
                padding={2}
                icon={TrashIcon}
                tone="critical"
                onClick={() => onRemove(id)}
              />
            </Tooltip>
          )}
          {onAddChild && showActions && (
            <AddChildButton id={id} onAdd={onAddChild} types={childTypes} />
          )}
        </Flex>
      </Card>
    </div>
  )
}

/** Sets `_ref`, weak until published when the document only exists as a draft */
function getReferencePatches(target: ReferenceTarget, schemaType: unknown): FormPatch[] {
  const weak =
    typeof schemaType === 'object' && schemaType !== null && 'weak' in schemaType
      ? schemaType.weak === true
      : false
  if (target.draftOnly) {
    return [
      set(true, ['_weak']),
      set({type: target.type, ...(weak ? {weak: true} : {})}, ['_strengthenOnPublish']),
      set(target.id, ['_ref']),
    ]
  }
  return [
    weak ? set(true, ['_weak']) : unset(['_weak']),
    unset(['_strengthenOnPublish']),
    set(target.id, ['_ref']),
  ]
}

function getReferenceId(value: unknown): string | undefined {
  const ref =
    typeof value === 'object' && value !== null && '_ref' in value ? value._ref : undefined
  return typeof ref === 'string' && ref ? ref : undefined
}

export const TreeItem = memo(TreeItemComponent, (previous, next) => {
  return (
    previous.item.id === next.item.id &&
    previous.item.parentId === next.item.parentId &&
    previous.item.depth === next.item.depth &&
    previous.item.collapsed === next.item.collapsed &&
    previous.member === next.member &&
    // Not `index`: rows after a moved row shift index on every projection change, and re-rendering
    // them all is the biggest React cost of a drag in a long tree. dnd-kit only uses a sortable's
    // index for its sortable plugins, its index transition and `move()`, which the tree doesn't use
    // (see `config`), so a stale index is harmless.
    previous.disabled === next.disabled &&
    previous.hasChildren === next.hasChildren &&
    previous.childrenField === next.childrenField &&
    previous.onRemove === next.onRemove &&
    previous.onCollapse === next.onCollapse &&
    previous.onItemOpen === next.onItemOpen &&
    previous.onItemPatch === next.onItemPatch &&
    previous.autoFocusSearch === next.autoFocusSearch &&
    previous.callbacks === next.callbacks &&
    previous.sortable === next.sortable &&
    previous.canHover === next.canHover &&
    previous.onAddChild === next.onAddChild &&
    previous.childTypes === next.childTypes
  )
})
