import {AddIcon} from '@sanity/icons/Add'
import {AddDocumentIcon} from '@sanity/icons/AddDocument'
import {CloseIcon} from '@sanity/icons/Close'
import {CopyIcon} from '@sanity/icons/Copy'
import {EllipsisHorizontalIcon} from '@sanity/icons/EllipsisHorizontal'
import {InsertAboveIcon} from '@sanity/icons/InsertAbove'
import {InsertBelowIcon} from '@sanity/icons/InsertBelow'
import {LaunchIcon} from '@sanity/icons/Launch'
import {SyncIcon} from '@sanity/icons/Sync'
import {TrashIcon} from '@sanity/icons/Trash'
import {Box, Button, Text} from '@sanity/ui'
import {Menu, MenuButton, MenuDivider, MenuItem} from '@sanity/ui/menu'
import {Popover, type PopoverProps} from '@sanity/ui/popover'
import {Tooltip} from '@sanity/ui/tooltip'
import {memo, useCallback, useEffect, useId, useState} from 'react'
import {useTranslation} from 'sanity/i18n'
import {IntentLink} from 'sanity/router'

import {sortableTreeLocaleNamespace} from './i18n'
import type {AddableType} from './schema-types'

/** Where a new item goes, relative to the row: a sibling before or after it, or inside it */
export type InsertPosition = 'before' | 'after' | 'child'

export interface ItemMenuProps {
  id: string
  disabled?: boolean
  onRemove?: (id: string) => void
  onCopy?: (id: string) => void
  onDuplicate?: (id: string) => void
  /** Adds a sibling before or after the item (with a type picked from `siblingTypes`) */
  onInsert?: (id: string, position: 'before' | 'after', typeName?: string) => void
  /** Which of "Add item before" and "Add item after" to offer (default both) */
  insertPositions?: readonly ('before' | 'after')[]
  siblingTypes: AddableType[]
  /** Adds an item inside this one (with a type picked from `childTypes`) */
  onAddChild?: (id: string, typeName?: string) => void
  childTypes: AddableType[]
  /** For a reference row: its replace action and the referenced document */
  reference?: {
    /** Whether the row shows its reference search in place of a picked reference */
    replacing: boolean
    onReplace: () => void
    documentId?: string
    documentType?: string
  }
  /**
   * Called with true while the menu or its type list is open (the row keeps showing the button,
   * though the pointer has moved on to the menu's popover), and false once both are closed
   */
  onActiveChange?: (active: boolean) => void
}

// Like the Studio's array item menu (PreviewItem and ReferenceItem in sanity/src/core/form/inputs)
const BOTH_POSITIONS = ['before', 'after'] as const
const MENU_POPOVER_PROPS = {portal: true, tone: 'default'} as const
// The Studio's menu items (sanity/src/ui-components/menuItem): size 1 text, padded 3
const ITEM_PROPS = {fontSize: 1, padding: 3} as const
const PICKER_PLACEMENT: Record<
  InsertPosition,
  Pick<PopoverProps, 'placement' | 'fallbackPlacements'>
> = {
  before: {placement: 'top-end', fallbackPlacements: ['bottom-end']},
  after: {placement: 'bottom-end', fallbackPlacements: ['top-end']},
  child: {placement: 'bottom-end', fallbackPlacements: ['top-end']},
}

/**
 * The row's "Show more" (⋯) menu: the Studio's own array item menu (Remove, Copy, Duplicate, Add
 * item before and after; for references also Replace and Open in new tab), with the tree's "Add
 * nested item"
 */
function ItemMenuComponent({
  id,
  disabled = false,
  onRemove,
  onCopy,
  onDuplicate,
  onInsert,
  insertPositions = BOTH_POSITIONS,
  siblingTypes,
  onAddChild,
  childTypes,
  reference,
  onActiveChange,
}: ItemMenuProps): React.JSX.Element | null {
  // The Studio's own strings, so the menu reads (and translates) like its arrays
  const {t: studioT} = useTranslation()
  const {t} = useTranslation(sortableTreeLocaleNamespace)
  const menuId = useId()
  const [buttonElement, setButtonElement] = useState<HTMLButtonElement | null>(null)
  // With several types, adding first shows a list of them next to the menu button, like the
  // Studio's insert menu
  const [picking, setPicking] = useState<InsertPosition | null>(null)

  const add = useCallback(
    (position: InsertPosition, typeName?: string) => {
      setPicking(null)
      if (position === 'child') onAddChild?.(id, typeName)
      else onInsert?.(id, position, typeName)
    },
    [id, onAddChild, onInsert],
  )
  const startAdding = useCallback(
    (position: InsertPosition) => {
      const types = position === 'child' ? childTypes : siblingTypes
      if (types.length > 1) setPicking((current) => (current === position ? null : position))
      else add(position)
    },
    [add, childTypes, siblingTypes],
  )
  const closePicker = useCallback(() => setPicking(null), [])
  const [menuOpen, setMenuOpen] = useState(false)
  const handleOpen = useCallback(() => {
    setPicking(null)
    setMenuOpen(true)
  }, [])
  const handleClose = useCallback(() => setMenuOpen(false), [])
  const active = menuOpen || picking !== null
  useEffect(() => {
    onActiveChange?.(active)
  }, [active, onActiveChange])
  // Unmounting while open (the row went away) leaves nothing to keep the button showing for
  useEffect(() => () => onActiveChange?.(false), [onActiveChange])

  const isReference = reference !== undefined
  const hasRef = Boolean(reference?.documentId)
  const isEditing = Boolean(reference?.replacing)
  const pickerTypes = picking === 'child' ? childTypes : siblingTypes
  // "Add item before..." with an ellipsis when it asks for a type first
  const addLabel = (label: string, types: AddableType[]) =>
    types.length > 1 ? `${label}...` : label

  const items = [
    onRemove && (
      <MenuItem
        {...ITEM_PROPS}
        key="remove"
        icon={TrashIcon}
        text={studioT(
          isReference ? 'inputs.reference.action.remove' : 'inputs.array.action.remove',
        )}
        tone="critical"
        onClick={() => onRemove(id)}
      />
    ),
    reference && (
      <MenuItem
        {...ITEM_PROPS}
        key="replace"
        icon={hasRef && isEditing ? CloseIcon : SyncIcon}
        text={studioT(
          hasRef && isEditing
            ? 'inputs.reference.action.replace-cancel'
            : 'inputs.reference.action.replace',
        )}
        onClick={reference.onReplace}
      />
    ),
    onCopy && (
      <MenuItem
        {...ITEM_PROPS}
        key="copy"
        icon={CopyIcon}
        text={studioT(isReference ? 'inputs.reference.action.copy' : 'inputs.array.action.copy')}
        onClick={() => onCopy(id)}
      />
    ),
    onDuplicate && (
      <MenuItem
        {...ITEM_PROPS}
        key="duplicate"
        icon={AddDocumentIcon}
        text={studioT(
          isReference ? 'inputs.reference.action.duplicate' : 'inputs.array.action.duplicate',
        )}
        onClick={() => onDuplicate(id)}
      />
    ),
    onInsert && siblingTypes.length > 0 && insertPositions.includes('before') && (
      <MenuItem
        {...ITEM_PROPS}
        key="insert-before"
        icon={InsertAboveIcon}
        text={addLabel(studioT('inputs.array.action.add-before'), siblingTypes)}
        onClick={() => startAdding('before')}
      />
    ),
    onInsert && siblingTypes.length > 0 && insertPositions.includes('after') && (
      <MenuItem
        {...ITEM_PROPS}
        key="insert-after"
        icon={InsertBelowIcon}
        text={addLabel(studioT('inputs.array.action.add-after'), siblingTypes)}
        onClick={() => startAdding('after')}
      />
    ),
    onAddChild && childTypes.length > 0 && (
      <MenuItem
        {...ITEM_PROPS}
        key="add-child"
        icon={AddIcon}
        text={addLabel(t('add-child'), childTypes)}
        onClick={() => startAdding('child')}
      />
    ),
  ].filter(Boolean)

  const openInNewTab = reference?.documentId && !isEditing && (
    <MenuItem
      {...ITEM_PROPS}
      as={IntentLink}
      data-as="a"
      icon={LaunchIcon}
      intent="edit"
      params={{id: reference.documentId, type: reference.documentType}}
      rel="noopener noreferrer"
      target="_blank"
      text={studioT('inputs.reference.action.open-in-new-tab')}
    />
  )

  if (!items.length && !openInNewTab) return null

  const showMore = studioT('common.context-menu-button.tooltip')

  return (
    <>
      <Tooltip
        content={
          <Text muted size={1}>
            {showMore}
          </Text>
        }
        animate
        disabled={picking !== null}
        fallbackPlacements={['right', 'left']}
        placement="top"
        portal
      >
        {/* The menu button doesn't pass the tooltip's ref and events on to its button: this does */}
        <Box display="inline-block">
          <MenuButton
            ref={setButtonElement}
            id={menuId}
            onOpen={handleOpen}
            onClose={handleClose}
            button={
              <Button
                aria-label={showMore}
                data-testid="tree-item-menu-button"
                disabled={disabled}
                icon={EllipsisHorizontalIcon}
                mode="bleed"
                padding={2}
                // Pressed while its type list shows, like the Studio's array item menu
                selected={picking !== null ? true : undefined}
              />
            }
            menu={
              <Menu>
                {items}
                {items.length > 0 && openInNewTab && <MenuDivider />}
                {openInNewTab}
              </Menu>
            }
            popover={MENU_POPOVER_PROPS}
          />
        </Box>
      </Tooltip>
      {picking && buttonElement && (
        <Popover
          {...PICKER_PLACEMENT[picking]}
          constrainSize
          content={
            <Menu shouldFocus="first" onClickOutside={closePicker} onEscape={closePicker}>
              {pickerTypes.map((type) => (
                <MenuItem
                  {...ITEM_PROPS}
                  key={type.name}
                  icon={type.icon}
                  text={type.title}
                  onClick={() => add(picking, type.name)}
                />
              ))}
            </Menu>
          }
          open
          portal
          referenceElement={buttonElement}
          tone="default"
        />
      )}
    </>
  )
}

export const ItemMenu = memo(ItemMenuComponent)
