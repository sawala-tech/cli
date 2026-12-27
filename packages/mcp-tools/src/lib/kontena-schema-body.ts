/**
 * JSON Schema of a Kontena schema body, so the model can see how a field looks.
 * The API validates it. Mirrors `SchemaFieldSchema` in sawala-cloud-core's
 * packages/shared-types; keep the field types in step.
 */
export const SCHEMA_BODY_PROPERTIES = {
  name: { type: 'string', description: 'Display name, e.g. `Blog posts`.' },
  type: {
    type: 'string',
    enum: ['collection', 'single'],
    description: '`collection` for many entries, `single` for one entry per locale (e.g. a home page).',
  },
  slug: { type: 'string', description: 'Used in API paths. Derived from the name if left out.' },
  locales: {
    type: 'array',
    items: { type: 'string' },
    description: 'Languages the content can have, e.g. `["id", "en"]`.',
  },
  fields: {
    type: 'array',
    description: 'The complete list of fields.',
    items: {
      type: 'object',
      properties: {
        name: { type: 'string', description: 'Key of the value in an entry, e.g. `published_at`.' },
        label: { type: 'string', description: 'Name shown to editors.' },
        type: {
          type: 'string',
          enum: [
            'text',
            'url',
            'richtext',
            'markdown',
            'number',
            'boolean',
            'date',
            'relation',
            'media',
            'file-private',
            'blocks',
            'component',
            'json',
            'select',
            'multiselect',
            'repeater',
          ],
        },
        required: { type: 'boolean' },
        options: {
          type: 'object',
          description:
            '`enum` lists the choices of `select` and `multiselect`. `targetSchema` (a slug) and `many` ' +
            'configure `relation`.',
        },
        subfields: {
          type: 'array',
          items: { type: 'object' },
          description: 'The fields inside a `repeater`, in the same shape.',
        },
      },
      required: ['name', 'type', 'required'],
    },
  },
}
