import { useTranslation } from "react-i18next";

/** What the page shows after a render error (the error itself is reported by the ClientErrorBoundary). */
export function ErrorFallback() {
  const { t } = useTranslation();
  return (
    <div role="alert" className="p-6">
      <h1 className="text-xl font-semibold">{t("errorTitle")}</h1>
      <p className="mt-2">{t("errorBody")}</p>
    </div>
  );
}
