// Calls the items endpoints of the API at /api/items through the web app's BFF, on the page's own origin: the BFF adds
// the signed-in staff member's session, and anyone may read the list.

import type { components } from "../../api/generated/schema";
import { appApi } from "../../lib/api";

/**
 * The API's item, from its OpenAPI document (src/api/generated/schema.d.ts, scripts/api-contract.mjs). The entity
 * marks only `name` as required, but the API writes every field.
 */
export type Item = Required<components["schemas"]["Item"]>;

/** Who may add, change and delete items; the page hides its forms without it, and the API checks every call. */
export const MANAGE_ITEMS = "Permissions.Items.Manage";

export const listItems = () => appApi.get<Item[]>("/items");

export const createItem = (name: string) => appApi.post<Item>("/items", { name });

export const updateItem = (item: Item) => appApi.put<Item>(`/items/${item.id}`, { name: item.name, done: item.done });

export const deleteItem = (id: number) => appApi.delete(`/items/${id}`);
