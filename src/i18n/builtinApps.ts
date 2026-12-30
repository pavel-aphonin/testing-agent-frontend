import type { AppPackageRead } from "@/types";

const summaries: Record<string, [string, string]> = {
  "genai-integration": [
    "Анализируйте результаты и уточняйте описания дефектов с помощью моделей.",
    "Analyze results and refine issue descriptions with AI models.",
  ],
  "jira-integration": [
    "Переносите дефекты в трекер вместе с шагами и вложениями.",
    "Send issues to your tracker with steps and attachments.",
  ],
  "hello-world": [
    "Пример подключения расширения к пространству.",
    "An example of connecting an extension to a workspace.",
  ],
};

export function localizeBuiltin(
  pkg: AppPackageRead,
  en: boolean,
): AppPackageRead {
  const summary = summaries[pkg.code];
  if (
    !Array.isArray(summary) ||
    pkg.owner_workspace_id ||
    pkg.author !== "Markov Team"
  )
    return pkg;
  return {
    ...pkg,
    name: pkg.code === "jira-integration" ? "Jira" : pkg.name,
    description: summary[en ? 1 : 0],
  };
}
