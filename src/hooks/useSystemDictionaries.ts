import { useQuery } from "@tanstack/react-query";
import { useCallback, useMemo } from "react";
import { useTranslation } from "react-i18next";

import { listRef, type RefRow } from "@/api/reference";

export type SystemDictKind =
  | "platforms"
  | "os-versions"
  | "device-types"
  | "action-types"
  | "test-data-types"
  | "app-categories"
  | "defect-statuses"
  | "defect-priorities"
  | "defect-severities"
  | "defect-kinds"
  | "exploration-modes"
  | "run-statuses"
  | "app-statuses"
  | "llm-providers"
  | "feedback-statuses";

const CYRILLIC_RE = /[А-Яа-яЁё]/;

export const EN_SYSTEM_DICT_OVERLAY: Record<
  string,
  Record<string, { name: string; description?: string }>
> = {
  platforms: {
    ios: {
      name: "iOS",
      description: "Apple iPhone and iPad simulators and physical devices",
    },
    android: {
      name: "Android",
      description: "Android emulators and physical devices",
    },
    web: {
      name: "Web",
      description: "Desktop and mobile web browsers",
    },
    desktop: {
      name: "Desktop",
      description: "Native macOS, Windows, and Linux desktop applications",
    },
  },
  "os-versions": {
    any: { name: "Any version", description: "Matches any available OS release" },
    latest: { name: "Latest stable", description: "Latest installed OS version" },
  },
  "device-types": {
    phone: { name: "Smartphone", description: "Mobile phone handset" },
    smartphone: { name: "Smartphone", description: "Mobile phone handset" },
    tablet: { name: "Tablet", description: "Tablet form-factor device" },
    desktop: { name: "Desktop", description: "Desktop window or workstation" },
    browser: { name: "Web Browser", description: "Browser viewport target" },
    simulator: { name: "Simulator", description: "Virtual iOS simulator" },
    emulator: { name: "Emulator", description: "Virtual Android emulator" },
    real_device: { name: "Physical Device", description: "USB/Wi-Fi connected hardware device" },
    tv: { name: "Smart TV", description: "Television or set-top box" },
    watch: { name: "Wearable", description: "Smartwatch device" },
  },
  "defect-statuses": {
    open: {
      name: "Open",
      description: "Newly discovered defect awaiting triage",
    },
    new: {
      name: "New",
      description: "Newly reported defect awaiting review",
    },
    confirmed: {
      name: "Confirmed",
      description: "Verified reproducible defect confirmed by QA",
    },
    in_progress: {
      name: "In progress",
      description: "Fix is currently being worked on",
    },
    resolved: {
      name: "Resolved",
      description: "Fix implemented and ready for verification",
    },
    closed: {
      name: "Closed",
      description: "Verified and closed",
    },
    false_positive: {
      name: "False positive",
      description: "Not an actual product bug (agent false alarm)",
    },
    wont_fix: {
      name: "Won't fix",
      description: "Intended behavior or accepted limitation",
    },
    duplicate: {
      name: "Duplicate",
      description: "Duplicate of an already tracked defect",
    },
  },
  "defect-kinds": {
    functional: {
      name: "Functional",
      description: "Broken business logic or incorrect feature behavior",
    },
    spec_mismatch: {
      name: "Spec mismatch",
      description: "Behavior diverges from product specification or scenario expectations",
    },
    ui: {
      name: "UI defect",
      description: "Clipped text, overlapping controls, or broken visual layout",
    },
    visual: {
      name: "Visual / Layout",
      description: "Clipped, overlapping, or broken UI layout",
    },
    validation: {
      name: "Validation error",
      description: "Missing, misleading, or incorrect input and form validation",
    },
    navigation: {
      name: "Navigation error",
      description: "Dead-end screen, broken route, or unexpected back transition",
    },
    performance: {
      name: "Performance",
      description: "Slow screen response, UI freeze, or excessive latency",
    },
    crash: {
      name: "Crash",
      description: "Unexpected process crash, fatal exception, or white screen",
    },
    freeze: {
      name: "Freeze / ANR",
      description: "Unresponsive UI screen or Application Not Responding state",
    },
    infra_noise: {
      name: "Infrastructure noise",
      description: "Simulator, network, or test environment glitch unrelated to product code",
    },
    network: {
      name: "Network / API",
      description: "HTTP 5xx response or failed backend request",
    },
    a11y: {
      name: "Accessibility",
      description: "WCAG contrast, focus, label, or screen-reader violation",
    },
    localization: {
      name: "Localization",
      description: "Untranslated copy, raw i18n keys, or broken locale formatting",
    },
    security: {
      name: "Security",
      description: "Authentication, authorization, or sensitive data exposure",
    },
  },
  "defect-severities": {
    blocker: {
      name: "Blocker",
      description: "App crash or complete block of primary flow without workaround",
    },
    critical: {
      name: "Critical",
      description: "Major feature failure or data loss without an acceptable workaround",
    },
    major: {
      name: "Major",
      description: "Significant functional or layout defect with a workaround",
    },
    minor: {
      name: "Minor",
      description: "Minor functional or UX inconvenience",
    },
    trivial: {
      name: "Trivial",
      description: "Cosmetic issue, typo, or minor visual alignment polish",
    },
    info: {
      name: "Info",
      description: "Informational observation or improvement suggestion",
    },
  },
  "defect-priorities": {
    urgent: {
      name: "Urgent",
      description: "Immediate hotfix required before release",
    },
    critical: {
      name: "Critical",
      description: "Highest priority for the active milestone",
    },
    high: {
      name: "High",
      description: "Must be resolved in the current release cycle",
    },
    medium: {
      name: "Medium",
      description: "Standard priority for upcoming iteration",
    },
    low: {
      name: "Low",
      description: "Fix when engineering capacity allows",
    },
  },
  "action-types": {
    tap: {
      name: "Tap",
      description: "Single tap or click on a UI element",
    },
    click: {
      name: "Click",
      description: "Single pointer click on an interactive element",
    },
    tap_at: {
      name: "Tap at coordinates",
      description: "Tap at explicit (x, y) screen coordinates",
    },
    double_tap: {
      name: "Double tap",
      description: "Rapid double tap gesture on an element",
    },
    double_click: {
      name: "Double click",
      description: "Double pointer click on an element",
    },
    right_click: {
      name: "Right click",
      description: "Secondary context-menu click on an element",
    },
    long_press: {
      name: "Long press",
      description: "Press and hold gesture to open context actions",
    },
    hover: {
      name: "Hover",
      description: "Move pointer over an element without clicking",
    },
    input: {
      name: "Text input",
      description: "Enter text into an input field",
    },
    type: {
      name: "Type text",
      description: "Type text into the currently focused input",
    },
    enter_text: {
      name: "Enter text",
      description: "Focus target field and enter text value",
    },
    clear_text: {
      name: "Clear field",
      description: "Clear existing text from an input control",
    },
    swipe: {
      name: "Swipe",
      description: "Directional touch swipe gesture across the screen",
    },
    swipe_up: {
      name: "Swipe up",
      description: "Swipe upward to reveal content below",
    },
    swipe_down: {
      name: "Swipe down",
      description: "Swipe downward to reveal content above",
    },
    swipe_left: {
      name: "Swipe left",
      description: "Swipe left across a carousel or screen",
    },
    swipe_right: {
      name: "Swipe right",
      description: "Swipe right across a carousel or screen",
    },
    scroll: {
      name: "Scroll",
      description: "Scroll viewport or scrollable container",
    },
    scroll_up: {
      name: "Scroll up",
      description: "Scroll container upward",
    },
    scroll_down: {
      name: "Scroll down",
      description: "Scroll container downward",
    },
    back: {
      name: "Back",
      description: "Navigate back to the previous screen",
    },
    navigate_back: {
      name: "Navigate back",
      description: "Trigger system or browser back navigation",
    },
    home: {
      name: "Home",
      description: "Return to device home screen",
    },
    wait: {
      name: "Wait",
      description: "Pause and wait for animations or network requests to settle",
    },
    assert: {
      name: "Assert",
      description: "Verify expected UI element, text, or screen state",
    },
    key_event: {
      name: "Key event",
      description: "Dispatch hardware button or keyboard key event",
    },
    key: {
      name: "Key",
      description: "Send keyboard key press",
    },
    press_key: {
      name: "Press key",
      description: "Press a specific keyboard key",
    },
    hide_keyboard: {
      name: "Hide keyboard",
      description: "Dismiss on-screen virtual keyboard",
    },
    launch_app: {
      name: "Launch app",
      description: "Start or bring the target application to foreground",
    },
    launch: {
      name: "Launch app",
      description: "Start target application",
    },
    open_url: {
      name: "Open URL",
      description: "Open web URL or deep link",
    },
    dismiss_alert: {
      name: "Dismiss dialog",
      description: "Dismiss system permission prompt or alert dialog",
    },
    done: {
      name: "Complete",
      description: "Mark scenario or exploration goal as completed",
    },
  },
  "exploration-modes": {
    ai: {
      name: "AI Only",
      description: "AI thoughtfully chooses and verifies every step like a human QA engineer",
    },
    ai_only: {
      name: "AI Only",
      description: "AI thoughtfully chooses and verifies every step like a human QA engineer",
    },
    llm_only: {
      name: "AI Only",
      description: "AI thoughtfully chooses and verifies every step like a human QA engineer",
    },
    hybrid: {
      name: "Hybrid",
      description: "Combines smart AI guidance with fast automated coverage of app sections",
    },
    mc: {
      name: "Fast traversal",
      description: "High-speed automated clicking across available controls without AI calls",
    },
    monte_carlo: {
      name: "Fast traversal",
      description: "High-speed automated clicking across available controls without AI calls",
    },
    deterministic: {
      name: "Code Only",
      description: "Fast algorithmic traversal and scenario execution without local AI models",
    },
    scenario: {
      name: "Scenario-guided",
      description: "Executes directed test scenario steps with AI recovery",
    },
  },
  "run-statuses": {
    pending: { name: "Pending", description: "Queued and waiting for an available worker slot" },
    queued: { name: "Queued", description: "Queued for execution" },
    starting: { name: "Starting", description: "Initializing worker session" },
    booting: { name: "Booting", description: "Booting simulator or emulator" },
    installing: { name: "Installing", description: "Installing application bundle" },
    running: { name: "Running", description: "Active exploration in progress" },
    paused: { name: "Paused", description: "Execution temporarily paused" },
    stopping: { name: "Stopping", description: "Gracefully stopping execution" },
    cancelling: { name: "Cancelling", description: "Cancellation requested by user" },
    cancelled: { name: "Cancelled", description: "Run stopped by user" },
    canceled: { name: "Cancelled", description: "Run stopped by user" },
    aborted: { name: "Aborted", description: "Run aborted before completion" },
    interrupted: { name: "Interrupted", description: "Run interrupted due to worker disconnect" },
    completed: { name: "Completed", description: "Run finished normally" },
    succeeded: { name: "Succeeded", description: "Run passed all checks" },
    failed: { name: "Failed", description: "Terminated with an execution error" },
    error: { name: "Error", description: "Infrastructure or runtime error" },
    timeout: { name: "Timed out", description: "Exceeded maximum run duration" },
    timed_out: { name: "Timed out", description: "Exceeded maximum run duration" },
  },
  "app-statuses": {
    draft: { name: "Draft", description: "Work in progress, visible only to author workspace" },
    pending: { name: "Pending review", description: "Submitted and awaiting moderator review" },
    in_review: { name: "In review", description: "Currently being reviewed by administrators" },
    approved: { name: "Published", description: "Approved and available in the App Store" },
    published: { name: "Published", description: "Available in the App Store" },
    rejected: { name: "Rejected", description: "Returned by moderator with revision notes" },
    archived: { name: "Archived", description: "Hidden from new installations" },
    disabled: { name: "Disabled", description: "Temporarily disabled by administrator" },
  },
  "test-data-types": {
    auth: {
      name: "Authentication",
      description: "Test accounts, logins, passwords, OTP codes, and tokens",
    },
    payment: {
      name: "Payment data",
      description: "Sandbox bank cards, billing details, and promo codes",
    },
    personal: {
      name: "Personal profile",
      description: "Synthetic names, phone numbers, emails, and addresses",
    },
    general: {
      name: "General data",
      description: "Search queries, form values, and domain test fixtures",
    },
    credentials: {
      name: "Credentials",
      description: "Login and password pairs for test environments",
    },
    api: {
      name: "API & Tokens",
      description: "API keys, endpoints, and headers",
    },
  },
  "app-categories": {
    integration: {
      name: "Integrations",
      description: "Issue trackers, CI/CD pipelines, and external service connectors",
    },
    automation: {
      name: "Automation",
      description: "Workflow triggers, scheduled hooks, and post-run processors",
    },
    visualization: {
      name: "Visualization",
      description: "Custom charts, analytics panels, and quality dashboards",
    },
    utility: {
      name: "Utilities",
      description: "Export helpers, inspectors, and productivity tools",
    },
    reporting: {
      name: "Reporting",
      description: "Custom test reports and executive summaries",
    },
    ai: {
      name: "AI Extensions",
      description: "LLM-assisted analysis and copilot tools",
    },
  },
  "llm-providers": {
    openai: {
      name: "OpenAI",
      description: "OpenAI GPT multimodal models via official API",
    },
    anthropic: {
      name: "Anthropic",
      description: "Anthropic Claude models via Messages API",
    },
    gemini: {
      name: "Google Gemini",
      description: "Google Gemini multimodal models",
    },
    google: {
      name: "Google Gemini",
      description: "Google Gemini / Vertex AI models",
    },
    openai_compatible: {
      name: "OpenAI-Compatible",
      description: "vLLM, LiteLLM, LM Studio, or corporate OpenAI-compatible gateway",
    },
    custom: {
      name: "Custom Endpoint",
      description: "Custom OpenAI-compatible HTTP endpoint",
    },
    vllm: {
      name: "vLLM",
      description: "Self-hosted high-throughput vLLM inference server",
    },
    litellm: {
      name: "LiteLLM",
      description: "Unified LiteLLM proxy gateway",
    },
    ollama: {
      name: "Ollama",
      description: "Local self-hosted Ollama model runner",
    },
    openrouter: {
      name: "OpenRouter",
      description: "OpenRouter multi-provider API gateway",
    },
    azure: {
      name: "Azure OpenAI",
      description: "Microsoft Azure OpenAI deployment",
    },
    azure_openai: {
      name: "Azure OpenAI",
      description: "Microsoft Azure OpenAI deployment",
    },
    gigachat: {
      name: "GigaChat",
      description: "Sber GigaChat API provider",
    },
    yandex: {
      name: "YandexGPT",
      description: "Yandex Cloud Foundation Models",
    },
    yandexgpt: {
      name: "YandexGPT",
      description: "Yandex Cloud Foundation Models",
    },
  },
  "feedback-statuses": {
    new: { name: "New", description: "Unread user submission" },
    open: { name: "Open", description: "Under review by team" },
    in_progress: { name: "In progress", description: "Being addressed" },
    resolved: { name: "Resolved", description: "Completed and answered" },
    closed: { name: "Closed", description: "Archived submission" },
  },
};

export const EN_NOTIFICATION_TYPE_OVERLAY: Record<
  string,
  { name: string; description?: string }
> = {
  system_group: { name: "System notifications", description: "Built-in platform events" },
  runs_group: { name: "Test runs", description: "Run lifecycle notifications" },
  workspaces_group: { name: "Workspaces", description: "Invitations and membership updates" },
  defects_group: { name: "Defects", description: "Discovered bugs and triage updates" },
  apps_group: { name: "Applications", description: "App Store moderation events" },
  run_completed: {
    name: "Run completed",
    description: "Sent when an exploration or scenario run finishes",
  },
  run_failed: {
    name: "Run failed",
    description: "Sent when a run terminates with an execution error",
  },
  run_cancelled: {
    name: "Run cancelled",
    description: "Sent when a run is stopped before completion",
  },
  run_started: {
    name: "Run started",
    description: "Sent when a queued run begins execution",
  },
  workspace_invite: {
    name: "Workspace invitation",
    description: "Invitation to join a shared team workspace",
  },
  workspace_member_added: {
    name: "Member joined",
    description: "A user joined the workspace",
  },
  workspace_role_changed: {
    name: "Role updated",
    description: "Your workspace or system role was changed",
  },
  defect_found: {
    name: "Defect found",
    description: "Sent when the agent discovers a new defect",
  },
  defect_critical: {
    name: "Critical defect",
    description: "Blocker or critical severity defect detected",
  },
  defect_status_changed: {
    name: "Defect status updated",
    description: "Defect lifecycle status changed",
  },
  app_approved: {
    name: "App approved",
    description: "Your extension package passed moderation and was published",
  },
  app_rejected: {
    name: "App rejected",
    description: "Your extension package was returned by moderation",
  },
  app_submitted: {
    name: "App submitted",
    description: "New app version submitted for moderation",
  },
  feedback_received: {
    name: "New feedback",
    description: "New user feedback item submitted from Help center",
  },
  feedback_replied: {
    name: "Feedback update",
    description: "Administrator updated or answered your feedback",
  },
  system: {
    name: "System notice",
    description: "General system notification",
  },
};

export const EN_ROLES_OVERLAY: Record<string, { name: string; description?: string }> = {
  system_roles: {
    name: "System roles",
    description: "Built-in RBAC roles managed by the platform",
  },
  admin: {
    name: "Administrator",
    description: "Full access to workspaces, runs, models, users, and system settings",
  },
  tester: {
    name: "Tester",
    description: "Can launch runs, author scenarios, manage test data, and triage defects",
  },
  viewer: {
    name: "Viewer",
    description: "Read-only access to dashboards, runs, scenarios, and reports",
  },
  qa_lead: {
    name: "QA Lead",
    description: "Manages scenarios, dictionaries, test runs, and workspace quality metrics",
  },
  developer: {
    name: "Developer",
    description: "Inspects run results, defects, and publishes workspace extensions",
  },
};

export const EN_SCENARIO_SHAPES_OVERLAY: Record<
  string,
  { name: string; description?: string }
> = {
  start: { name: "Start", description: "Entry point of the scenario graph" },
  end: { name: "End", description: "Successful scenario completion node" },
  tap: { name: "Tap element", description: "Tap or click a target UI element" },
  action_tap: { name: "Tap element", description: "Tap or click a target UI element" },
  double_tap: { name: "Double tap", description: "Double tap on a target UI element" },
  long_press: { name: "Long press", description: "Long press on a target UI element" },
  input: { name: "Enter text", description: "Type text into a form input field" },
  type: { name: "Type text", description: "Type text into a focused field" },
  action_input: { name: "Enter text", description: "Type text into a form input field" },
  swipe: { name: "Swipe", description: "Perform directional swipe gesture" },
  scroll: { name: "Scroll", description: "Scroll screen or container" },
  back: { name: "Navigate back", description: "Return to the previous screen" },
  wait: { name: "Wait", description: "Pause execution for UI stabilization" },
  goal: { name: "AI Goal", description: "High-level sub-goal achieved autonomously by AI" },
  decision: { name: "Condition / Branch", description: "Conditional branch based on screen state" },
  screen_check: { name: "Screen assertion", description: "Verify expected screen or UI state" },
  assert: { name: "Assertion", description: "Verify element presence or text" },
  loop_back: { name: "Loop / Retry", description: "Repeat steps until condition holds" },
  sub_scenario: { name: "Sub-scenario", description: "Invoke a reusable nested scenario" },
  group: { name: "Step group", description: "Visual container grouping related steps" },
};

export function applySystemDictOverlay(
  kind: string,
  rows: RefRow[],
  isEn: boolean,
): RefRow[] {
  if (!isEn || rows.length === 0) return rows;
  const overlay = EN_SYSTEM_DICT_OVERLAY[kind];
  if (!overlay) return rows;
  return rows.map((r) => {
    const tr = overlay[r.code];
    if (!tr) return r;
    if (r.is_system === false && !CYRILLIC_RE.test(r.name)) return r;
    return {
      ...r,
      name: tr.name,
      description:
        tr.description !== undefined &&
        (!r.description || r.is_system !== false || CYRILLIC_RE.test(r.description))
          ? tr.description
          : r.description,
    };
  });
}

export function useSystemDict(
  kind: SystemDictKind,
  activeOnly = false,
  enabled = true,
): {
  rows: RefRow[];
  byCode: Map<string, RefRow>;
  isLoading: boolean;
} {
  const { i18n } = useTranslation();
  const isEn = (i18n.resolvedLanguage || i18n.language || "ru")
    .toLowerCase()
    .startsWith("en");
  const params: Record<string, string> = activeOnly ? { active_only: "true" } : {};
  const q = useQuery({
    queryKey: ["ref", kind, activeOnly ? "active" : "all"],
    queryFn: () => listRef(kind, params),
    enabled,
    staleTime: 60_000,
  });

  const rows = useMemo(() => {
    const raw = q.data ?? [];
    const filtered = activeOnly ? raw.filter((r) => r.is_active !== false) : raw;
    return applySystemDictOverlay(kind, filtered, isEn);
  }, [q.data, activeOnly, isEn, kind]);

  const byCode = useMemo(() => {
    const m = new Map<string, RefRow>();
    for (const r of rows) {
      m.set(r.code, r);
    }
    return m;
  }, [rows]);

  return { rows, byCode, isLoading: q.isLoading };
}

const FALLBACK_ACTION_NAMES_RU: Record<string, string> = {
  tap: "Нажатие",
  click: "Клик",
  tap_at: "Нажатие по координатам",
  double_tap: "Двойное нажатие",
  double_click: "Двойной клик",
  right_click: "Правый клик",
  long_press: "Долгое нажатие",
  hover: "Наведение",
  type: "Ввод текста",
  input: "Ввод текста",
  enter_text: "Ввод текста",
  clear_text: "Очистка поля",
  swipe: "Свайп",
  swipe_up: "Свайп вверх",
  swipe_down: "Свайп вниз",
  swipe_left: "Свайп влево",
  swipe_right: "Свайп вправо",
  scroll: "Прокрутка",
  scroll_up: "Прокрутка вверх",
  scroll_down: "Прокрутка вниз",
  back: "Назад",
  navigate_back: "Назад",
  home: "Домой",
  wait: "Ожидание",
  assert: "Проверка",
  key_event: "Клавиша",
  key: "Клавиша",
  press_key: "Нажатие клавиши",
  hide_keyboard: "Скрыть клавиатуру",
  launch_app: "Запуск приложения",
  launch: "Запуск приложения",
  open_url: "Открытие ссылки",
  dismiss_alert: "Закрытие диалога",
  done: "Завершение",
};

const FALLBACK_ACTION_NAMES_EN: Record<string, string> = {
  tap: "Tap",
  click: "Click",
  tap_at: "Tap at coordinates",
  double_tap: "Double tap",
  double_click: "Double click",
  right_click: "Right click",
  long_press: "Long press",
  hover: "Hover",
  type: "Type text",
  input: "Text input",
  enter_text: "Enter text",
  clear_text: "Clear field",
  swipe: "Swipe",
  swipe_up: "Swipe up",
  swipe_down: "Swipe down",
  swipe_left: "Swipe left",
  swipe_right: "Swipe right",
  scroll: "Scroll",
  scroll_up: "Scroll up",
  scroll_down: "Scroll down",
  back: "Back",
  navigate_back: "Navigate back",
  home: "Home",
  wait: "Wait",
  assert: "Assert",
  key_event: "Key event",
  key: "Key",
  press_key: "Press key",
  hide_keyboard: "Hide keyboard",
  launch_app: "Launch app",
  launch: "Launch app",
  open_url: "Open URL",
  dismiss_alert: "Dismiss dialog",
  done: "Complete",
};

const COORD_ARROW_RE =
  /^@?\(\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*\)\s*(?:→|->)\s*@?\(\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*\)$/;
const SINGLE_COORD_RE = /^@?\(\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*\)$/;

function detectIsEn(byCode?: Map<string, RefRow>, explicitIsEn?: boolean): boolean {
  if (typeof explicitIsEn === "boolean") return explicitIsEn;
  const tapRow = byCode?.get("tap");
  if (tapRow?.name) {
    return !CYRILLIC_RE.test(tapRow.name);
  }
  try {
    const saved = typeof localStorage !== "undefined" ? localStorage.getItem("ta-language") : null;
    if (saved) return saved.toLowerCase().startsWith("en");
  } catch {
    /* ignore storage errors */
  }
  if (typeof document !== "undefined" && document.documentElement.lang) {
    return document.documentElement.lang.toLowerCase().startsWith("en");
  }
  return false;
}

function quoteTarget(text: string, isEn: boolean): string {
  return isEn ? `"${text}"` : `«${text}»`;
}

function describeSwipeVector(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  isEn: boolean,
): string {
  const dx = x2 - x1;
  const dy = y2 - y1;
  if (Math.hypot(dx, dy) < 12) {
    return isEn
      ? `Tap (${Math.round(x1)}, ${Math.round(y1)})`
      : `Нажатие (${Math.round(x1)}, ${Math.round(y1)})`;
  }
  if (Math.abs(dy) >= Math.abs(dx)) {
    if (isEn) {
      return dy < 0 ? "Scroll down (swipe up)" : "Scroll up (swipe down)";
    }
    return dy < 0 ? "Прокрутка вниз (свайп вверх)" : "Прокрутка вверх (свайп вниз)";
  }
  if (isEn) {
    return dx < 0 ? "Swipe left" : "Swipe right";
  }
  return dx < 0 ? "Свайп влево" : "Свайп вправо";
}

export function formatTransitionAction(
  actionType?: string | null,
  actionDetail?: unknown,
  byCode?: Map<string, RefRow>,
  explicitIsEn?: boolean,
): string {
  const isEn = detectIsEn(byCode, explicitIsEn);
  const fallbackMap = isEn ? FALLBACK_ACTION_NAMES_EN : FALLBACK_ACTION_NAMES_RU;
  const defaultActionWord = isEn ? "Action" : "Действие";

  const code = (actionType ?? "").trim().toLowerCase();
  const dictRow = code && byCode ? byCode.get(code) : undefined;
  const resolvedDictName =
    dictRow?.name && (!isEn || !CYRILLIC_RE.test(dictRow.name))
      ? dictRow.name
      : undefined;
  const baseLabel =
    resolvedDictName ||
    fallbackMap[code] ||
    (actionType ? actionType : defaultActionWord);

  let targetText = "";
  let directionOverride = "";

  if (typeof actionDetail === "string") {
    const trimmed = actionDetail.trim();
    const arrow = COORD_ARROW_RE.exec(trimmed);
    if (arrow) {
      directionOverride = describeSwipeVector(
        Number(arrow[1]),
        Number(arrow[2]),
        Number(arrow[3]),
        Number(arrow[4]),
        isEn,
      );
    } else if (SINGLE_COORD_RE.test(trimmed)) {
      const m = SINGLE_COORD_RE.exec(trimmed)!;
      targetText = `(${Math.round(Number(m[1]))}, ${Math.round(Number(m[2]))})`;
    } else {
      targetText = trimmed;
    }
  } else if (actionDetail && typeof actionDetail === "object") {
    const d = actionDetail as Record<string, unknown>;
    if (typeof d.direction === "string" && (code.includes("swipe") || code.includes("scroll"))) {
      const dirMap: Record<string, string> = isEn
        ? {
            up: "Swipe up",
            down: "Swipe down",
            left: "Swipe left",
            right: "Swipe right",
          }
        : {
            up: "Свайп вверх",
            down: "Свайп вниз",
            left: "Свайп влево",
            right: "Свайп вправо",
          };
      directionOverride = dirMap[d.direction.toLowerCase()] ?? "";
    }
    const start = Array.isArray(d.start) ? d.start : null;
    const end = Array.isArray(d.end) ? d.end : null;
    if (!directionOverride && start && end && start.length >= 2 && end.length >= 2) {
      directionOverride = describeSwipeVector(
        Number(start[0]),
        Number(start[1]),
        Number(end[0]),
        Number(end[1]),
        isEn,
      );
    }
    const rawTarget =
      (typeof d.label === "string" && d.label.trim()) ||
      (typeof d.element_label === "string" && d.element_label.trim()) ||
      (typeof d.target === "string" && d.target.trim()) ||
      (typeof d.text === "string" && d.text.trim()) ||
      (typeof d.element_id === "string" && d.element_id.trim()) ||
      "";
    if (rawTarget) {
      const arrow = COORD_ARROW_RE.exec(rawTarget);
      if (arrow) {
        if (!directionOverride) {
          directionOverride = describeSwipeVector(
            Number(arrow[1]),
            Number(arrow[2]),
            Number(arrow[3]),
            Number(arrow[4]),
            isEn,
          );
        }
      } else if (SINGLE_COORD_RE.test(rawTarget)) {
        const m = SINGLE_COORD_RE.exec(rawTarget)!;
        targetText = `(${Math.round(Number(m[1]))}, ${Math.round(Number(m[2]))})`;
      } else {
        targetText = rawTarget;
      }
    }
  }

  if (directionOverride) {
    return targetText && !targetText.startsWith("(")
      ? `${directionOverride} · ${quoteTarget(targetText, isEn)}`
      : directionOverride;
  }

  if (!targetText) return baseLabel;
  if (targetText.startsWith("(")) {
    return `${baseLabel} ${targetText}`;
  }
  const clipped = targetText.length > 48 ? `${targetText.slice(0, 47)}…` : targetText;
  if (
    code === "tap" ||
    code === "click" ||
    code === "double_tap" ||
    code === "double_click" ||
    code === "right_click" ||
    code === "long_press"
  ) {
    return `${baseLabel} ${quoteTarget(clipped, isEn)}`;
  }
  if (code === "type" || code === "input" || code === "enter_text") {
    return `${baseLabel}: ${quoteTarget(clipped, isEn)}`;
  }
  return `${baseLabel} ${quoteTarget(clipped, isEn)}`;
}

export function useActionLabel() {
  const { i18n } = useTranslation();
  const isEn = (i18n.resolvedLanguage || i18n.language || "ru")
    .toLowerCase()
    .startsWith("en");
  const { rows, byCode, isLoading } = useSystemDict("action-types");
  const fallbackMap = isEn ? FALLBACK_ACTION_NAMES_EN : FALLBACK_ACTION_NAMES_RU;
  const defaultActionWord = isEn ? "Action" : "Действие";

  const getActionName = useCallback(
    (code?: string | null): string => {
      const norm = (code ?? "").trim().toLowerCase();
      if (!norm) return defaultActionWord;
      return byCode.get(norm)?.name || fallbackMap[norm] || code || defaultActionWord;
    },
    [byCode, defaultActionWord, fallbackMap],
  );
  const formatAction = useCallback(
    (actionType?: string | null, actionDetail?: unknown): string =>
      formatTransitionAction(actionType, actionDetail, byCode, isEn),
    [byCode, isEn],
  );
  return { rows, byCode, isLoading, getActionName, formatAction };
}
