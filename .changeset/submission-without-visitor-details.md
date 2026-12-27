---
"@sawala/mcp-tools": patch
"@sawala/mcp": patch
---

`sawala_formulir_get_submission` no longer returns the visitor's IP address and browser details (`ip` and `userAgent`), so they aren't sent to your AI app. The answers and all other fields stay the same. You can still see both values in the Formulir dashboard and API.
