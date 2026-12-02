import { beforeAll } from "vitest";
import { frameworkI18n, LAZY_NAMESPACES, loadNamespaces } from "./i18n";

// jsdom has no matchMedia; the framework's toasts (in the staff area's user management) ask it for the colour scheme.
window.matchMedia ??= (query: string) =>
  ({
    matches: false,
    media: query,
    onchange: null,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  }) as MediaQueryList;

// The components render with the app's i18n, in English.
beforeAll(async () => {
  await frameworkI18n.init("en-US");
  await loadNamespaces(LAZY_NAMESPACES);
});
