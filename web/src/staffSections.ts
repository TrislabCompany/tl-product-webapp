// What the framework's modules add to the staff area (/admin), below its summary. The staff area and a module's
// feature never import each other; this file joins them, and App.tsx passes the list to the staff page. Each
// section loads when the staff area shows it. A module's line goes with the module, and this whole file with the
// staff area.
import { lazy } from "react"; // module:invoice-documents
import type { StaffSection } from "./features/admin/AdminPage";

import { generatedStaffSections } from "./modules.g";

export const staffSections: StaffSection[] = [
  lazy(() => import("./features/invoice-documents/InvoiceDocumentsSection")), // module:invoice-documents
  // The product's own web features, generated from their module.web.json (docs/modules.md).
  ...generatedStaffSections,
];
