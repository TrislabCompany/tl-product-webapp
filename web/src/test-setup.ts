import { beforeAll } from "vitest";
import { frameworkI18n, LAZY_NAMESPACES, loadNamespaces } from "./i18n";

// The components render with the app's i18n, in English.
beforeAll(async () => {
  await frameworkI18n.init("en-US");
  await loadNamespaces(LAZY_NAMESPACES);
});
