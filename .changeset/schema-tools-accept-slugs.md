---
"@sawala/mcp": patch
"@sawala/mcp-tools": patch
---

`sawala_kontena_update_schema` and `sawala_kontena_delete_schema` now accept a schema's slug, as their descriptions say. Before, only the schema's id worked, and a slug always failed with "not found".
