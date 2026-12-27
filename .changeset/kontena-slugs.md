---
"@sawala/cli": minor
---

`sawala kontena` commands now accept a slug everywhere they say they do:

- `schema update`, `schema delete`, `entry update`, `entry publish`, `entry unpublish` and `entry delete` work with a slug. Before, only the id worked and a slug gave "not found".
- If a slug exists in several locales, those `entry` commands stop and ask for `--locale` instead of guessing. `update`, `publish` and `unpublish` have this flag now too.
- `entry get` reads the entry of a single-type schema: leave out the slug and pass `--locale`. It also finds a slug that exists only in a locale other than `en`.
- `entry list` and `schema list` show everything, not only the first page.
- The help for `entry update` now says what it does: in a collection schema, fields you leave out keep their value.
