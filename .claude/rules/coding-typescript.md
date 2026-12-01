---
paths:
  - "web/src/**/*.ts"
  - "web/src/**/*.tsx"
  - "web/src/**/*.css"
---

# TypeScript coding standards

Checked by: `pnpm --dir web test`, which runs `tsc --noEmit` (strict), ESLint (`web/eslint.config.js`: recommended, typescript-eslint, react-hooks, react-refresh), which fails on any warning (`--max-warnings 0`), and Vitest. A `.tsx` file exports only components: a context, its hook or a helper goes in its own `.ts` file. `ci / ci` runs it.

## Types

- No `any`. Use `unknown` and narrow it, or write the type. An `as` cast only at a boundary where the shape is known (a parsed response), as in `api.ts`.
- The API's types come from its OpenAPI document: `node scripts/api-contract.mjs` writes `openapi/Api.json` and `web/src/api/generated/schema.d.ts`, and the feature's `api.ts` aliases them (`type Schemas = components["schemas"]`). Never edit the generated files; run the script in the same PR as the endpoint and commit what it writes. `ci / ci` fails when they are out of date (`--check`). The generated types make every property required and type numbers as `number`, as the API writes them. Hand-write a type only where the document lacks it, and say why.

## Components

- Function components; a page is the default export of `<Feature>Page.tsx`, smaller components are named exports. The file is named after the component, in PascalCase.
- Props typed with a `type <Name>Props`. State stays in the page until two pages need it.
- Hooks follow the rules of hooks (lint-checked).

## Errors and logging

- `api.ts` throws an `ApiError` (`web/src/lib/apiError.ts`, built by `apiErrorFrom`) with the method, path, status and the ProblemDetails `traceId`; the page shows the message in its error state. Never swallow a rejected promise.
- No `console.log` in committed code. A `console.warn` or `console.error` only where the user can't be told, with a short `<area>: <what>` message and no personal data.
- When the API returns ProblemDetails, show its `traceId` with the error, so the user can quote it (`logging.md`).

## Texts

- Every text on screen goes in `web/src/locales/en-US/<namespace>.json` and the same key in `sl-SI/`, and is read with `useTranslation(<namespace>)` and `t()`. No literal text in JSX or in an attribute such as `aria-label`. `web/src/i18n.test.ts` fails on a key one language lacks or on different `{{placeholders}}`; the keys are typed against the English catalogs (`i18next.d.ts`), so `tsc` fails on a key that does not exist.
- A new namespace is added to `web/src/i18n.ts` and to both language folders: to `eagerCatalogs` only when the first screen needs it, otherwise to `lazyCatalogs`, loaded by its page (`loadNamespaces`, as `App.tsx` does for `admin`). `pnpm run check:i18n` keeps the first screen's texts within their budget. Dates and numbers go through the formatters of `@trislabcompany/framework-ui` (`formatDate`, `formatNumber`, `formatMoney`), in the language on screen; the API sends values, never formatted text.
- `@trislabcompany/framework-ui` is the framework's package: a missing feature or a bug in it is a change in `tl-framework`, not a copy here.

## The client contract

How the front end meets the server (D-45 and D-46 of tl-product-ideas); a module's client package follows it too.

- Call the relative `/api` only, through the feature's `api.ts` and the generated types. Never put the API's address in code or in `/config.json`.
- Gate by the user's permissions, which the server returns (`/identity/me` and `/identity/permissions`, used from step 38b) and the query cache holds. Hiding a button is a convenience: the server checks again. Never decide from a role name or a token claim.
- **Tokens.** The target is a BFF that holds the session in an httpOnly cookie, so the browser holds no token (step 38b). Until then the staff area keeps the access token in `sessionStorage` (`web/src/lib/session.ts`, which the staff area writes and the items page reads), with no refresh. Don't add another place that stores a token, and never log one.
- A module's client package exports only its index (pages, sections, an API client, its i18n namespace, routes as values). Import another package only through its public index, never a deep path.
- Runtime settings are `PUBLIC_*` only (`lib/config.ts`); a secret never gets that name.

## Look

- Colours, the font and the radius are the theme's variables (`var(--primary)`, `var(--border)`, `var(--radius-sm)`), never a value. The product's look is `web/src/theme.css`, the only file with colours; `styles.css` holds the layout ([docs/theme.md](../../docs/theme.md)). `framework-ui-check-colors src` fails on a hex value, a colour function or Tailwind's palette anywhere else, and `src/theme.test.ts` on a variable set outside `theme.css`.

## Naming

| Thing | Shape | Example |
|---|---|---|
| Page / component | PascalCase | `ItemsPage` |
| API function | `<verb><Thing>` | `listItems`, `createItem` |
| Hook | `use<Thing>` | `useItems` |
| Test | next to the file, `<File>.test.tsx` | `ItemsPage.test.tsx` |
