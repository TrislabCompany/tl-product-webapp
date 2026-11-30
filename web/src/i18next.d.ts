import "i18next";
import type { Catalogs } from "./i18n";

// Types every t() key against the en-US catalogs, eager and lazy, so a key a namespace lacks fails `tsc`.
declare module "i18next" {
  interface CustomTypeOptions {
    defaultNS: "common";
    resources: Catalogs;
  }
}
