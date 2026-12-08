import { PartiesProvider, type PartiesRoute } from "@trislabcompany/module-parties";
import { lazy } from "react";
import { loadNamespaces } from "../../i18n";
import { api } from "../../lib/api";

/** Where the staff area mounts the Parties pages: /admin/parties, /admin/parties/:partyId. */
export const PARTIES_PATH = "/admin/parties";

/**
 * One page of the Parties module as a lazy component: its code and its texts load together, when it first opens.
 * The module needs its provider above each page, with the app's client and the path it is mounted at.
 * Wrapping each page is enough: the module keeps one query cache of its own for every provider, so the list
 * and a party's page share it when the user moves from one to the other.
 */
export const partiesPage = (route: PartiesRoute) =>
  lazy(() =>
    Promise.all([route.load(), loadNamespaces(route.namespaces)]).then(([{ default: Page }]) => ({
      default: () => (
        <PartiesProvider client={api} basePath={PARTIES_PATH}>
          <Page />
        </PartiesProvider>
      ),
    })),
  );
