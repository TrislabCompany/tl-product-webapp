import { createFrameworkI18n, namespacesFromGlob, type Catalog } from "@trislabcompany/framework-ui";
import { identityTranslations } from "@trislabcompany/module-identity"; // feature:staff-area
import { partiesTranslations } from "@trislabcompany/module-parties"; // module:parties
import { generatedLazyCatalogs } from "./modules.g";
import common from "./locales/en-US/common.json";
import items from "./locales/en-US/items.json";

// The app's texts, in English (en-US) and Slovenian (sl-SI), as the framework requires: every text is in both
// (docs/architecture.md). Each language is one file per namespace, loaded only when a page uses it.
//
// - en-US of the first screen (the shell and the items page) is in the main bundle: the first paint never
//   waits for a text.
// - en-US of a page only some users open is its own small chunk, loaded with the page (loadNamespaces).
// - sl-SI is one small chunk per namespace, loaded when the language is on screen and a page uses it.
//
// Vite names each chunk by its content's hash, so the web app lets the browser keep it for a year (src/Web/StaticSite.cs). A
// feature adds its namespace here (eager or lazy) and its file in both language folders.
export const eagerCatalogs = {
  common,
  items,
} satisfies Record<string, Catalog>;

const lazyCatalogs = {
  admin: () => import("./locales/en-US/admin.json"), // feature:staff-area
  // The staff area's user management: its namespaces (identity*), loaded with its pages. // feature:staff-area
  ...identityTranslations["en-US"], // feature:staff-area
  // The Parties pages (staff area): the namespace `parties`. // module:parties
  ...partiesTranslations["en-US"], // module:parties
  // The namespaces of the product's own web features, generated from their module.web.json (docs/modules.md).
  ...generatedLazyCatalogs,
} satisfies Record<string, () => Promise<{ default: Catalog }>>;

export type LazyNamespace = keyof typeof lazyCatalogs;

/** Every lazy namespace, for the tests, which render pages without their routes. */
export const LAZY_NAMESPACES = Object.keys(lazyCatalogs) as LazyNamespace[];

type Loaded<T> = T extends () => Promise<{ default: infer C }> ? C : never;

// What i18next.d.ts checks every t() key against: the eager and lazy catalogs together. A product without a lazy
// namespace keeps an empty lazyCatalogs, and this still compiles.
export type Catalogs = typeof eagerCatalogs & {
  [K in LazyNamespace]: Loaded<(typeof lazyCatalogs)[K]>;
};

export const frameworkI18n = createFrameworkI18n<LazyNamespace>({
  // Two apps on one origin need different keys, or one would switch the other's language.
  storageKey: "tl-product-webapp.web",
  eager: eagerCatalogs,
  lazy: lazyCatalogs,
  languages: {
    "sl-SI": {
      ...namespacesFromGlob(import.meta.glob("./locales/sl-SI/*.json")),
      ...identityTranslations["sl-SI"], // feature:staff-area
      ...partiesTranslations["sl-SI"], // module:parties
    },
  },
  // The texts the administrator changed without a release (the framework's Translations module), over each
  // namespace once it has loaded; the browser revalidates them with their ETag. Namespaces are `web.<name>`.
  overrides: { url: "/api/v1/translations/overrides", namespace: (ns) => `web.${ns}` }, // module:translations
});

export const i18n = frameworkI18n.i18n;
export const changeLanguage = frameworkI18n.changeLanguage;
export const loadNamespaces = frameworkI18n.loadNamespaces;
