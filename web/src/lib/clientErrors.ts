// The front end's errors go to the web app's BFF (POST /bff/client-errors), which writes one log line for each
// (D-48 of tl-product-ideas, .claude/rules/logging.md). framework-ui's reporter does the sending: the X-CSRF header,
// no repeats, at most ten per page load, no query string or personal data. Don't call the endpoint yourself.
import { installClientErrorReporting, type InstallClientErrorReportingOptions } from "@trislabcompany/framework-ui";

/** Reports the window's errors and unhandled rejections; returns the reporter for the error boundary. */
export function startClientErrorReporting(options?: InstallClientErrorReportingOptions) {
  return installClientErrorReporting(options).reporter;
}
