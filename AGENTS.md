# AGENTS.md

Cabidela (`@cloudflare/cabidela`) is a small, eval-less JSON Schema validator that runs in Cloudflare Workers. It is published to npm and used in production, so behaviour changes matter more than new features.

## Layout

- `src/index.ts`: the `Cabidela` class. `parseSubSchema` is the recursive validator; `parseList` evaluates `oneOf`/`anyOf` branches; `parseObject` handles properties, `required`, `additionalProperties` and `unevaluatedProperties`.
- `src/helpers.ts`: schema pre-processing (`traverseSchema` resolves `$ref`, `$merge`, `$patch`), `resolvePayload`, `getMetaData` (detects payload types; arrays made only of numbers/strings also get the `binary` pseudo-type) and `pathToString` (JSON Pointer paths, root is `/`).
- `tests/`: vitest suites, numbered by area (`20-composition`, `50-defaults`, `60-error-messages`, ...). `tests/lib/fake-cabidela.ts` wraps either Cabidela or AJV with the same API.
- `benchmarks/`: vitest benches comparing Cabidela with AJV.
- `scripts/`: ad-hoc experiment scripts, not part of the build or tests.
- `demo/`: separate Workers playground app with its own `package.json`.
- `README.md` is the user documentation; keep it in sync with any option or keyword change.

## Commands

[Vite+](https://viteplus.dev) builds, tests and lints the project; its config is in `vite.config.ts`.

Development needs Node 22.18+ or 24.11+ (see `.nvmrc`; CI uses Node 24, which npm trusted publishing needs). The published code uses `Set.prototype.difference`/`union`, which need Node 22+.

- `npm test`: Cabidela test suite.
- `npm run test-all`: Cabidela suite, then the same suite against AJV (`AJV=true`).
- `npm run build`: builds `dist/` (CJS, ESM, `.d.ts`) with `vp pack`.
- `npm run check`: lints and type-checks with `vp check`; `npm run check:fix` also applies safe lint fixes. The repo has no formatter. Rules that are off are listed with reasons in `vite.config.ts`.
- `npm run benchmark`: benchmarks. The README's numbers come from the "single" rounds (a new validator per payload); update them when performance changes.

Performance: most users create a new `Cabidela` per payload, so per-instance caches don't help them and their setup cost counts. Don't cache what's cheap to recompute, avoid `delete` and per-call object copies in hot paths, and use `resolvePath`/`isObject` instead of `resolvePayload` when you don't need the metadata.

## Testing rules

- Every test runs twice: against Cabidela and against AJV. AJV is the reference for spec behaviour, so a new test that passes in Cabidela but fails under AJV means the expectation (or Cabidela) is wrong.
- Use `test.skipIf(process.env.AJV)` only for Cabidela-specific features AJV does not have (`$merge`, `$patch`, `getSchema`, error message text, Cabidela-only quirks).
- Known pre-existing AJV failure: `70-complex-examples > multiple $merges and $refs` (AJV can't do `$merge` and the test isn't skipped). Don't treat it as a regression.
- Add regression tests for every bug fix, and include the negative case (input that must still be rejected).

## Behaviour-sensitive areas

- `oneOf` counts every branch that validates without throwing (`rounds++` in `parseList`). Anything that lets a non-matching branch return without throwing creates false "2 matches found" errors. Branches must throw on type mismatch.
- An absent optional property with a `oneOf` schema is skipped (returns 0) and applies no branch defaults.
- `parseList` only adds `type` to a branch when the parent schema has one.
- `oneOf`/`anyOf`/`allOf` failures throw at any level when the value is present; for an absent optional property they return 0 instead.
- `required` passes when the key is present in the payload (or was set by a default). An absent optional object's own `required` isn't checked.
- Evaluated properties (for `unevaluatedProperties`) live in `EvaluatedProperties` layers: `oneOf`/`anyOf` branches, `allOf` entries and `not` each get a `layer()`, merged into the parent only when they pass (never for `not`). Never copy the whole set per branch: it holds every evaluated path in the payload, so copying makes validation quadratic (check `benchmarks/20-chat.bench.ts`).
- `allOf` checks each entry separately (with the parent's `type`), it doesn't merge them.
- After a `oneOf`/`anyOf` matches, `parseRest` checks the rest of the schema (cached per schema, annotation-only keywords ignored).
- Defaults: an absent array/object takes its own `default` and is then validated and filled in. Without one, its properties' defaults create it only if they meet all its `required` keys (a deliberate Cabidela feature, tested in `50-defaults`; AJV never creates objects). Deferred defaults (inside `oneOf`/`anyOf` branches) never replace a value that's already set.
- The tests' AJV is draft-07 with `removeAdditional: true`: it ignores `unevaluatedProperties` and strips extra properties instead of rejecting them. Check such cases against `ajv/dist/2020` directly and skip them under AJV.
- `type` arrays (e.g. `["string", "null"]`) are not supported.
- Binary arrays (only numbers/strings) skip `items` validation on purpose.
- Error message text is part of the public contract: downstream code and tests match on it (e.g. `oneOf at '/' not met, N matches found`). Changing it is a breaking change.

## Releasing

- **Every push to `main` publishes to npm and GitHub Packages and creates a GitHub release** (`.github/workflows/npm-publish-github-packages.yml`) if the version in `package.json` isn't on npm yet. Bump the version and date the `CHANGELOG.md` entry before merging to `main`; without a bump, nothing is published.
- npm publishing uses trusted publishing (OIDC), not a token: the trusted publisher on npmjs.com is tied to this repository and the workflow's filename, so renaming the workflow breaks publishing.
- Work happens on `dev` and is merged into `main` through a pull request.
- Users typically depend on a caret range, and on 0.x versions `^0.2.4` accepts any 0.2.x, so behaviour changes must bump the minor version (0.x.0), not the patch.
- Record user-visible behaviour changes in `CHANGELOG.md`, including stricter or looser validation and error message changes.

## Style

- TypeScript, 2-space indent, 120-column lines, LF (`.editorconfig`); Prettier defaults otherwise.
- Keep the runtime dependency-free and eval-free so it keeps working in Workers.
- Comments are sparse; add one only when the behaviour isn't obvious from the code.
