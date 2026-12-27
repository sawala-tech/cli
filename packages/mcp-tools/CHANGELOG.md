# @sawala/mcp-tools

## 0.2.0

### Minor Changes

- e562715: Clearer Kontena, Formulir and Berkasna tools:

  - Updating, publishing, unpublishing and deleting an entry now work with its slug, as described. Before, only the id worked. If the slug exists in several locales, the tool asks for `locale` instead of guessing.
  - `sawala_kontena_get_entry` can read the entry of a single-type schema: leave out `slugOrId` and pass `locale`.
  - `sawala_kontena_list_entries` takes `limit`, `cursor` and `search`. `sawala_kontena_list_schemas` and `sawala_formulir_list_forms` take `limit` and `cursor`. Before, only the first page was reachable.
  - `sawala_formulir_list_submissions` returns 25 submissions per page by default, not 50.
  - The create and update schema tools describe what a field looks like.
  - Tools that change or publish content are now labelled as such, so your app may ask you before it runs them.
  - Descriptions match what the API does. For example, updating the entry of a single-type schema replaces all its content.

## 0.1.1

### Patch Changes

- cd7fe60: `sawala_kontena_update_schema` and `sawala_kontena_delete_schema` now accept a schema's slug, as their descriptions say. Before, only the schema's id worked, and a slug always failed with "not found".
