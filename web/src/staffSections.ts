// What the framework's modules add to the staff area (/admin), below its summary. The staff area and a module's
// feature never import each other; this file joins them, and App.tsx passes the list to the staff page. Each
// section loads when the staff area shows it. init-product removes a module's line, or this whole file with the
// staff area (scripts/init/choices.json).
import { lazy } from "react"; // module:invoice-documents
import type { StaffSection } from "./features/admin/AdminPage";

export const staffSections: StaffSection[] = [
  lazy(() => import("./features/invoice-documents/InvoiceDocumentsSection")), // module:invoice-documents
];
