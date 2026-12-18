# Changelog

All notable changes to this project will be documented in this file.

## [0.3.0] - Unreleased

This release makes validation stricter and closer to the JSON Schema spec. Payloads that passed before may now fail, and vice versa.

### Added

- `$patch` keyword (opt-in with `usePatch: true`) to remove properties from a schema

### Changed

- Nested `oneOf` is now enforced. Previously only a root-level `oneOf` could fail; nested ones passed silently
- `oneOf` now counts a branch as a match whenever it validates. For example, `{}` now matches `{ type: "object", properties: { a: { type: "string" } } }`, so schemas that rely on such a branch failing will now accept more payloads
- `type: "object"` and `type: "array"` now reject values of the wrong type, including `null`
- An absent optional property with a `oneOf` schema is skipped instead of failing
- `oneOf` error messages now end in `N matches found` instead of `N matches`
- Fixed `maxProperties` error messages reporting the `minProperties` value
- Fixed `oneOf` branches without a `type` failing type checks
- Fixed `not: { type: "object" }` wrongly failing for non-object values
- Fixed `minProperties`/`maxProperties` on nested objects counting the root payload's keys
- Fixed properties matched by an `additionalProperties` schema not satisfying `required`
- Fixed `additionalProperties` checking keys that contain `/` under the wrong name
- Fixed `allOf` entries without a `type` failing type checks when the parent schema has no `type`
- Fixed properties evaluated by a failed `oneOf`/`anyOf` branch counting as evaluated for `unevaluatedProperties`
- `{ type: "array" }` without `items` now allows any items instead of failing
- The `false` schema now rejects any value as a property, `additionalProperties`, `items` (except arrays of numbers/strings, which skip `items`) or `oneOf`/`anyOf`/`allOf` entry
- Fixed a `TypeError` when `errorMessages` is set and a schema is missing
- Fixed `$merge` merging arrays of objects pairwise instead of concatenating them, and crashing when merging an object with an array
- Up to ~2.8x faster validation of `oneOf`/`anyOf` schemas: errors from rejected branches no longer capture stack traces, and derived `oneOf`/`anyOf`/`allOf` schemas are cached per instance
- Because of that caching, call `setSchema()` after changing a schema object in place
- `throw()` is now typed as returning `never`

## [0.2.4] - 2025-03-24

### Changed

- Fixed a bug where root level $ref's were not being resolved correctly

## [0.2.3] - 2025-03-19

### Changed

- Documentation typos

### Added

- Benchmarking tests for $merge

## [0.1.2] - 2025-03-07

### Added

- $merge support - see README for more information

## [0.1.1] - 2025-02-26

### Added

- Added support for $id, $ref and $defs - https://json-schema.org/understanding-json-schema/structuring
- Added support for not - https://json-schema.org/understanding-json-schema/reference/combining#not

## [0.0.19] - 2025-02-26

### Added

- Added support for applying defaults with anyOf/oneOf and tests

### Changed

- Minor code refactoring for better readability

## [0.0.18] - 2025-02-20

### Added

- Constant values support https://json-schema.org/understanding-json-schema/reference/const
- CHANGELOG.md file
