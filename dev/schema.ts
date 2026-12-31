import {DocumentIcon} from '@sanity/icons/Document'
import {LinkIcon} from '@sanity/icons/Link'
import {PackageIcon} from '@sanity/icons/Package'
import {defineArrayMember, defineField, defineType} from 'sanity'

import {validateTreeDepth} from '../src'

const menuItem = defineType({
  name: 'menuItem',
  title: 'Menu item',
  type: 'object',
  fields: [
    defineField({name: 'title', type: 'string', validation: (rule) => rule.required()}),
    defineField({name: 'url', type: 'string'}),
    defineField({name: 'children', type: 'array', of: [defineArrayMember({type: 'menuItem'})]}),
  ],
  preview: {select: {title: 'title', subtitle: 'url'}},
})

/** A menu item with a hidden `hidden` field: its rows get the eye button that hides and shows it */
const sectionItem = defineType({
  name: 'sectionItem',
  title: 'Section',
  type: 'object',
  fields: [
    defineField({name: 'hidden', title: 'Hidden', type: 'boolean', hidden: true}),
    defineField({name: 'title', type: 'string'}),
    defineField({name: 'url', type: 'string'}),
    defineField({
      name: 'children',
      type: 'array',
      of: [defineArrayMember({type: 'sectionItem'})],
    }),
  ],
  preview: {select: {title: 'title', subtitle: 'url'}},
})

/** A menu item whose link is a `sanity-plugin-link-picker` field (label, URL or page) */
const linkItem = defineType({
  name: 'linkItem',
  title: 'Link',
  type: 'object',
  icon: LinkIcon,
  fields: [
    defineField({name: 'hidden', title: 'Hidden', type: 'boolean', hidden: true}),
    defineField({name: 'link', type: 'link'}),
    defineField({name: 'children', type: 'array', of: [defineArrayMember({type: 'linkItem'})]}),
  ],
  preview: {
    select: {label: 'link.label', url: 'link.url', pageTitle: 'link.reference.title'},
    prepare: ({label, url, pageTitle}) => ({title: label || pageTitle || url}),
  },
})

const menuDivider = defineType({
  name: 'menuDivider',
  title: 'Divider',
  type: 'object',
  fields: [defineField({name: 'label', type: 'string'})],
})

/** Items whose field names collide with the tree's internal bookkeeping */
const fieldsItem = defineType({
  name: 'fieldsItem',
  title: 'Fields item',
  type: 'object',
  fields: [
    defineField({name: 'title', type: 'string'}),
    defineField({name: 'id', type: 'string'}),
    defineField({name: 'index', type: 'number'}),
    defineField({name: 'depth', type: 'string'}),
    defineField({name: 'parentId', type: 'string'}),
    defineField({name: 'collapsed', type: 'boolean'}),
    defineField({name: 'children', type: 'array', of: [defineArrayMember({type: 'fieldsItem'})]}),
  ],
})

/** A document that menus link to */
const page = defineType({
  name: 'page',
  title: 'Page',
  type: 'document',
  icon: DocumentIcon,
  fields: [
    defineField({name: 'title', type: 'string'}),
    defineField({name: 'slug', type: 'string'}),
  ],
  preview: {select: {title: 'title', subtitle: 'slug'}},
})

/** Another document type menus link to, so a reference can point to more than one type */
const product = defineType({
  name: 'product',
  title: 'Product',
  type: 'document',
  icon: PackageIcon,
  fields: [
    defineField({name: 'title', type: 'string'}),
    defineField({name: 'sku', type: 'string'}),
  ],
  preview: {select: {title: 'title', subtitle: 'sku'}},
})

/** A reference to a page: a leaf in the tree (references have no `children`) */
const pageReference = defineArrayMember({
  type: 'reference',
  title: 'Page',
  to: [{type: 'page'}],
  validation: (rule) => rule.required(),
})

/**
 * A menu item that links to a page and can still hold nested items: the pattern for "a link
 * with children" (a reference itself can't have children)
 */
const navItem = defineType({
  name: 'navItem',
  title: 'Menu item',
  type: 'object',
  icon: LinkIcon,
  fields: [
    defineField({name: 'title', type: 'string'}),
    defineField({name: 'link', type: 'reference', to: [{type: 'page'}]}),
    defineField({
      name: 'children',
      type: 'array',
      of: [defineArrayMember({type: 'navItem'}), pageReference],
    }),
  ],
  preview: {
    select: {title: 'title', linkTitle: 'link.title'},
    prepare: ({title, linkTitle}) => ({title: title || linkTitle}),
  },
})

/** A page in a sitemap: its nested pages are in `subpages` (the tree's `options.childrenField`) */
const sitemapPage = defineType({
  name: 'sitemapPage',
  title: 'Page',
  type: 'object',
  icon: DocumentIcon,
  fields: [
    defineField({name: 'title', type: 'string'}),
    defineField({name: 'slug', type: 'string'}),
    defineField({
      name: 'subpages',
      type: 'array',
      of: [defineArrayMember({type: 'sitemapPage'})],
    }),
  ],
  preview: {select: {title: 'title', subtitle: 'slug'}},
})

/** A named array type: the tree should apply to it too */
const menuTree = defineType({
  name: 'menuTree',
  title: 'Menu tree',
  type: 'array',
  of: [defineArrayMember({type: 'menuItem'})],
  options: {tree: true},
})

const title = defineField({name: 'title', type: 'string'})

export const schemaTypes = [
  menuItem,
  sectionItem,
  linkItem,
  menuDivider,
  fieldsItem,
  menuTree,
  page,
  product,
  navItem,
  sitemapPage,
  defineType({
    // Nested items in a field other than `children`
    name: 'sitemap',
    title: 'Sitemap',
    type: 'document',
    fields: [
      title,
      defineField({
        name: 'items',
        type: 'array',
        of: [defineArrayMember({type: 'sitemapPage'})],
        options: {tree: true, childrenField: 'subpages'},
        validation: (rule) => rule.custom(validateTreeDepth()),
      }),
    ],
  }),
  defineType({
    name: 'menu',
    title: 'Menu',
    type: 'document',
    fields: [
      title,
      defineField({
        name: 'items',
        type: 'array',
        of: [defineArrayMember({type: 'menuItem'})],
        options: {tree: true, maxDepth: 3},
        validation: (rule) => rule.custom(validateTreeDepth()),
      }),
    ],
  }),
  defineType({
    name: 'linksMenu',
    title: 'Links menu',
    type: 'document',
    fields: [
      title,
      defineField({
        name: 'items',
        type: 'array',
        of: [defineArrayMember({type: 'linkItem'})],
        // Opening an item goes straight to the link picker's URL search. Links to a page fall
        // back to the first field: the picker's page preview doesn't take focus from the Studio
        options: {
          tree: true,
          focusField: ({value}) =>
            isRecord(value.link) && value.link.reference ? undefined : 'link.url',
        },
      }),
    ],
  }),
  // Sections (with a `hidden` field) get the eye button; dividers (without one) don't
  defineType({
    name: 'sectionsMenu',
    title: 'Sections',
    type: 'document',
    fields: [
      title,
      defineField({
        name: 'items',
        type: 'array',
        of: [defineArrayMember({type: 'sectionItem'}), defineArrayMember({type: 'menuDivider'})],
        options: {tree: true},
      }),
    ],
  }),
  defineType({
    name: 'readOnlyMenu',
    title: 'Read-only menu',
    type: 'document',
    fields: [
      title,
      defineField({
        name: 'items',
        type: 'array',
        readOnly: true,
        of: [defineArrayMember({type: 'menuItem'})],
        options: {tree: true},
      }),
    ],
  }),
  defineType({
    name: 'namedMenu',
    title: 'Named array menu',
    type: 'document',
    fields: [title, defineField({name: 'items', type: 'menuTree'})],
  }),
  defineType({
    name: 'mixedMenu',
    title: 'Mixed menu',
    type: 'document',
    fields: [
      title,
      defineField({
        name: 'items',
        type: 'array',
        of: [defineArrayMember({type: 'menuItem'}), defineArrayMember({type: 'menuDivider'})],
        options: {tree: true},
      }),
    ],
  }),
  defineType({
    name: 'optionsMenu',
    title: 'Options menu',
    type: 'document',
    fields: [
      title,
      defineField({
        name: 'items',
        type: 'array',
        of: [defineArrayMember({type: 'menuItem'})],
        options: {tree: true, sortable: false, disableActions: ['add', 'remove']},
      }),
    ],
  }),
  defineType({
    // The Studio's own array input (no `options.tree`): the reference for how dragging looks
    name: 'nativeMenu',
    title: 'Native array menu',
    type: 'document',
    fields: [
      title,
      defineField({name: 'items', type: 'array', of: [defineArrayMember({type: 'menuItem'})]}),
    ],
  }),
  defineType({
    name: 'fieldsMenu',
    title: 'Fields menu',
    type: 'document',
    fields: [
      title,
      defineField({
        name: 'items',
        type: 'array',
        of: [defineArrayMember({type: 'fieldsItem'})],
        options: {tree: true},
      }),
    ],
  }),
  defineType({
    // Menu items mixed with references to pages, at any depth
    name: 'pageMenu',
    title: 'Page menu',
    type: 'document',
    fields: [
      title,
      defineField({
        name: 'items',
        type: 'array',
        of: [defineArrayMember({type: 'navItem'}), pageReference],
        options: {tree: true},
      }),
    ],
  }),
  defineType({
    // The Studio's own array input with page references: the reference for the reference rows' menu
    name: 'nativePageMenu',
    title: 'Native page menu',
    type: 'document',
    fields: [
      title,
      defineField({
        name: 'items',
        type: 'array',
        of: [defineArrayMember({type: 'navItem'}), pageReference],
      }),
    ],
  }),
  defineType({
    name: 'readOnlyPageMenu',
    title: 'Read-only page menu',
    type: 'document',
    readOnly: true,
    fields: [
      title,
      defineField({
        name: 'items',
        type: 'array',
        of: [defineArrayMember({type: 'navItem'}), pageReference],
        options: {tree: true},
      }),
    ],
  }),
  defineType({
    // References to more than one document type, a weak reference, and a filtered one
    name: 'linkMenu',
    title: 'Link menu',
    type: 'document',
    fields: [
      title,
      defineField({
        name: 'items',
        type: 'array',
        of: [
          defineArrayMember({type: 'navItem'}),
          defineArrayMember({
            type: 'reference',
            name: 'link',
            title: 'Page or product',
            to: [{type: 'page'}, {type: 'product'}],
          }),
          defineArrayMember({
            type: 'reference',
            name: 'weakPage',
            title: 'Page (weak)',
            weak: true,
            to: [{type: 'page'}],
          }),
          defineArrayMember({
            type: 'reference',
            name: 'productPage',
            title: 'Product page',
            to: [{type: 'page'}],
            options: {filter: 'slug match $prefix', filterParams: {prefix: '/products*'}},
          }),
        ],
        options: {tree: true},
      }),
    ],
  }),
]

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}
