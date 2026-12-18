import { Alert, Button } from "antd";
import { useTranslation } from "react-i18next";

export function QueryErrorAlert({
  error,
  onRetry,
  title,
}: {
  error: unknown;
  onRetry?: () => void;
  title?: string;
}) {
  const { t, i18n } = useTranslation();
  if (!error) return null;
  const isEn = (i18n.resolvedLanguage || i18n.language || "ru")
    .toLowerCase()
    .startsWith("en");
  const detail =
    (error as { response?: { data?: { detail?: unknown } } })?.response?.data?.detail;
  const msg =
    typeof detail === "string" && detail.trim()
      ? detail
      : t("common.loadErrorDesc", {
          defaultValue: isEn
            ? "Check server connection and try again."
            : "Проверьте соединение с сервером и повторите попытку.",
        });
  return (
    <Alert
      type="error"
      showIcon
      style={{ marginBottom: 16 }}
      title={
        title ||
        t("common.loadErrorTitle", {
          defaultValue: isEn
            ? "Failed to load data"
            : "Не удалось загрузить данные",
        })
      }
      description={msg}
      action={
        onRetry ? (
          <Button size="small" onClick={onRetry}>
            {t("common.retry", { defaultValue: isEn ? "Retry" : "Повторить" })}
          </Button>
        ) : undefined
      }
    />
  );
}
