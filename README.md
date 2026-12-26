# contract-guard

Zero-dependency JSON Schema validator, breaking-change diff CLI, and Cloudflare Worker API.

## Features
- **Validate (`validateSchema`)**: Checks `type`, `required`, `properties`, `additionalProperties`, `enum`, `minLength`/`maxLength`, `minimum`/`maximum`, `pattern`, `format` (`email`, `uuid`, `uri`, `date-time`), and `items`.
- **Diff (`diffSchemas`)**: Detects breaking vs non-breaking schema evolution (removed properties, newly required fields, narrowed types/enums/bounds, `additionalProperties: false`).
- **CLI**: `node src/cli.js validate <schema.json> <data.json>` / `diff <old.json> <new.json>`
- **Worker API**: `GET /health`, `POST /validate`, `POST /diff`

## Tests
```bash
npm test
```
