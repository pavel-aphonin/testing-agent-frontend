import {
  ApiOutlined,
  AppleOutlined,
  AppstoreAddOutlined,
  ArrowRightOutlined,
  BranchesOutlined,
  CheckCircleFilled,
  CloudServerOutlined,
  CodeOutlined,
  ControlOutlined,
  DeploymentUnitOutlined,
  DownloadOutlined,
  EyeOutlined,
  FileSearchOutlined,
  LockFilled,
  MobileOutlined,
  RocketOutlined,
  SafetyCertificateOutlined,
  SwapOutlined,
  ThunderboltFilled,
} from "@ant-design/icons";
import { useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";

import { ThemeSwitcher } from "@/components/AppLayout";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { MarkovLogo } from "@/components/MarkovLogo";
import { DEFAULT_BRANDING, useBranding } from "@/hooks/useBranding";
import { useResolvedTheme } from "@/hooks/useResolvedTheme";
import { useAuthStore } from "@/store/auth";
import { resolveAppConsoleHref } from "@/utils/domainRouting";

const DOWNLOAD_MACOS_URL = "/downloads/MarkovAgent-macos-arm64.zip";
const APP_VERSION_LABEL = "v0.16.7";

type HeroTab = "models" | "connection" | "live" | "simulators";

interface FeatureItem {
  icon: ReactNode;
  title: string;
  desc: string;
  badge: string;
  accent: "indigo" | "blue" | "emerald" | "red";
}

interface TierItem {
  ram: string;
  name: string;
  footprint: string;
  desc: string;
  bullets: string[];
  featured?: boolean;
}

export function LandingPage() {
  const { i18n } = useTranslation();
  const navigate = useNavigate();
  const resolvedTheme = useResolvedTheme();
  const isDark = resolvedTheme === "dark";
  const branding = useBranding();
  const authToken = useAuthStore((s) => s.token);
  const isAuthed = Boolean(authToken && authToken.trim());

  const [heroTab, setHeroTab] = useState<HeroTab>("models");

  const isEn = (i18n.resolvedLanguage || i18n.language || "ru")
    .toLowerCase()
    .startsWith("en");

  const isDefaultBrand =
    !branding.productName ||
    branding.productName === DEFAULT_BRANDING.productName ||
    branding.productName === "Марков" ||
    branding.productName === "Markov";

  const brandName = isDefaultBrand ? (isEn ? "Markov" : "Марков") : branding.productName;

  const targetPath: "/dashboard" | "/login" = isAuthed ? "/dashboard" : "/login";
  const consoleHref = resolveAppConsoleHref(targetPath);
  const isExternalConsole = consoleHref.startsWith("http");

  const openConsole = () => {
    if (isExternalConsole) {
      window.location.href = consoleHref;
    } else {
      navigate(consoleHref);
    }
  };

  const primaryActionLabel = isAuthed
    ? isEn
      ? "Open App"
      : "Открыть приложение"
    : isEn
    ? "Open app.markovagent.app"
    : "Войти в приложение";

  // ── 1:1 macOS 27.3 Liquid Glass Palette (synced with LiquidGlassTheme.swift) ──
  const lg = {
    canvasBg: isDark
      ? "#080B14"
      : "linear-gradient(160deg, #DCE8FA 0%, #EDF3FC 48%, #E5EEFB 100%)",
    textPrimary: isDark ? "#F5F7FF" : "#0F172A",
    textSecondary: isDark ? "rgba(226, 232, 255, 0.68)" : "rgba(15, 23, 42, 0.66)",
    textTertiary: isDark ? "rgba(200, 210, 240, 0.46)" : "rgba(15, 23, 42, 0.46)",

    // Outer translucent window shell (`r=24`)
    windowFill: isDark ? "rgba(14, 19, 32, 0.58)" : "rgba(248, 251, 255, 0.62)",
    windowBorder: isDark ? "rgba(255, 255, 255, 0.16)" : "rgba(255, 255, 255, 0.88)",
    windowOuterShadow: isDark
      ? "inset 0 1px 0 rgba(255, 255, 255, 0.22), 0 32px 84px rgba(0, 0, 0, 0.62)"
      : "inset 0 1px 0 rgba(255, 255, 255, 0.95), 0 28px 72px rgba(15, 23, 42, 0.13), 0 0 0 1px rgba(15, 23, 42, 0.07)",

    // Floating Liquid Glass Sidebar (`r=14`)
    sidebarFill: isDark ? "rgba(20, 27, 44, 0.48)" : "rgba(226, 234, 247, 0.56)",
    sidebarSelectedFill: isDark ? "rgba(56, 189, 248, 0.20)" : "rgba(0, 98, 204, 0.14)",
    sidebarSelectedBorder: isDark ? "rgba(56, 189, 248, 0.36)" : "rgba(0, 98, 204, 0.24)",

    // Grouped Glass Cards (`r=16` / `r=14`)
    cardFill: isDark ? "rgba(24, 31, 49, 0.52)" : "rgba(255, 255, 255, 0.64)",
    cardElevatedFill: isDark ? "rgba(30, 38, 60, 0.56)" : "rgba(255, 255, 255, 0.78)",
    cardBorder: isDark ? "rgba(255, 255, 255, 0.13)" : "rgba(15, 23, 42, 0.10)",
    cardShadow: isDark
      ? "inset 0 1px 0 rgba(255, 255, 255, 0.14), 0 16px 40px rgba(0, 0, 0, 0.30)"
      : "inset 0 1px 0 rgba(255, 255, 255, 0.92), 0 14px 36px rgba(15, 23, 42, 0.06)",

    insetFieldFill: isDark ? "rgba(9, 12, 22, 0.54)" : "rgba(255, 255, 255, 0.84)",
    capsuleFill: isDark ? "rgba(28, 35, 54, 0.62)" : "rgba(255, 255, 255, 0.72)",
    hairline: isDark ? "rgba(255, 255, 255, 0.08)" : "rgba(15, 23, 42, 0.08)",

    // Accents
    red: isDark ? "#EE3424" : "#D9291A",
    redTint: isDark ? "rgba(238, 52, 36, 0.16)" : "rgba(217, 41, 26, 0.10)",
    redText: isDark ? "#FF7A6B" : "#C92416",

    indigoFill: isDark ? "#6366F1" : "#4F46E5",
    indigoText: isDark ? "#A5B4FC" : "#4338CA",
    indigoTint: isDark ? "rgba(99, 102, 241, 0.18)" : "rgba(79, 70, 229, 0.10)",

    blueFill: isDark ? "#0A84FF" : "#0062CC",
    blueText: isDark ? "#38BDF8" : "#0062CC",
    blueTint: isDark ? "rgba(10, 132, 255, 0.18)" : "rgba(0, 98, 204, 0.10)",

    emerald: isDark ? "#30D158" : "#16A34A",
    emeraldText: isDark ? "#34D399" : "#136F30",
    emeraldTint: isDark ? "rgba(48, 209, 88, 0.15)" : "rgba(22, 163, 74, 0.11)",
  };

  const glassCardStyle: CSSProperties = {
    background: lg.cardFill,
    backdropFilter: "blur(26px) saturate(170%)",
    WebkitBackdropFilter: "blur(26px) saturate(170%)",
    border: `1px solid ${lg.cardBorder}`,
    boxShadow: lg.cardShadow,
    borderRadius: 18,
  };

  const metrics = isEn
    ? [
        { value: "≤ 1 sec", label: "Target step speed via PUCT + Go-Explore & speculative execution", accent: lg.emeraldText },
        { value: "13 AI Roles", label: "Specialized multi-agent pipeline: one cognitive role — one agent", accent: lg.indigoText },
        { value: "16 → 96+ GB", label: "Scales from Core-Only Macs (< 300 MB) to AI Only workstations", accent: lg.blueText },
        { value: "Cloud & On-Prem", label: "Identical operation on Markov Cloud or air-gapped enterprise servers", accent: lg.redText },
      ]
    : [
        { value: "≤ 1 сек", label: "Целевая скорость шага обхода (PUCT + Go-Explore и спекулятивный запуск)", accent: lg.emeraldText },
        { value: "13 ролей AI", label: "Специализированный конвейер: одна когнитивная роль — один агент", accent: lg.indigoText },
        { value: "16 → 96+ ГБ", label: "От лёгкого режима «Только ядро» (< 300 МБ) до «Только AI · 13 ролей»", accent: lg.blueText },
        { value: "Cloud и On-Prem", label: "Единая архитектура в облаке и внутри закрытого контура компании", accent: lg.redText },
      ];

  const features: FeatureItem[] = isEn
    ? [
        {
          icon: <BranchesOutlined />,
          badge: "PUCT + Go-Explore",
          accent: "blue",
          title: "Autonomous Screen-Graph Discovery",
          desc: "Maps every reachable screen and transition without getting trapped in infinite product feeds, catalogs, or duplicate cards.",
        },
        {
          icon: <DeploymentUnitOutlined />,
          badge: "Visual Scenarios",
          accent: "indigo",
          title: "Graph Scenario Builder & Encrypted Vault",
          desc: "Compose login, debug-menu, or payment flows visually and grant the agent scoped credentials from the encrypted vault at launch.",
        },
        {
          icon: <EyeOutlined />,
          badge: "Live Stream",
          accent: "emerald",
          title: "Real-Time Simulator Mirror & Hot Snapshots",
          desc: "Watch live iOS Simulator and Android Emulator video through NAT in the browser, and branch runs instantly from any saved screen snapshot.",
        },
        {
          icon: <FileSearchOutlined />,
          badge: "RAG Compliance",
          accent: "red",
          title: "Knowledge Base & Spec Verification",
          desc: "Upload specifications and user guides — the agent cross-checks live screens against requirements and files reproducible defects.",
        },
        {
          icon: <AppstoreAddOutlined />,
          badge: "Configurable",
          accent: "indigo",
          title: "System Dictionaries, Dashboards & RBAC",
          desc: "Customize defect statuses, priorities, permissions, analytics widgets, and workspace palettes with full RU / EN localization.",
        },
        {
          icon: <CloudServerOutlined />,
          badge: "Enterprise Scale",
          accent: "blue",
          title: "Built for Thousands of Concurrent Runs",
          desc: "Stateless cloud control plane pairs with fleets of Apple Silicon nodes and isolated simulator pools.",
        },
      ]
    : [
        {
          icon: <BranchesOutlined />,
          badge: "PUCT + Go-Explore",
          accent: "blue",
          title: "Умный обход и живой граф экранов",
          desc: "Автоматически строит карту состояний и переходов любого приложения, не застревая в бесконечных лентах, каталогах и однотипных карточках.",
        },
        {
          icon: <DeploymentUnitOutlined />,
          badge: "Визуальные сценарии",
          accent: "indigo",
          title: "Графовый редактор и хранилище данных",
          desc: "Собирайте сложные сценарии входа, скрытых стендовых меню и переводов из готовых блоков с подстановкой данных из зашифрованного хранилища.",
        },
        {
          icon: <EyeOutlined />,
          badge: "Прямой эфир",
          accent: "emerald",
          title: "Живая видео-трансляция и горячие слепки",
          desc: "Смотрите поток экрана iOS Simulator и Android Emulator в реальном времени без открытия портов и стартуйте новые проверки с любого экрана.",
        },
        {
          icon: <FileSearchOutlined />,
          badge: "База знаний RAG",
          accent: "red",
          title: "Сверка интерфейса с документацией",
          desc: "Загружайте ТЗ и регламенты — агент проверяет соответствие экранов спецификации и оформляет дефекты с шагами воспроизведения.",
        },
        {
          icon: <AppstoreAddOutlined />,
          badge: "Гибкая настройка",
          accent: "indigo",
          title: "Справочники, дашборды и роли RBAC",
          desc: "Настраивайте статусы и приоритеты багов, права доступа, аналитические виджеты и цветовую палитру под стандарты вашей команды.",
        },
        {
          icon: <CloudServerOutlined />,
          badge: "Масштабирование",
          accent: "blue",
          title: "Тысячи параллельных запусков",
          desc: "Лёгкий управляющий контур объединяет рабочие станции Mac и серверные фермы эмуляторов для одновременной работы больших команд.",
        },
      ];

  const aiRoles = isEn
    ? [
        "Action Planner",
        "Visual UI Grounder",
        "Screen Semantic Naming",
        "Subgoal Architect",
        "Defect & Crash Detector",
        "RAG Spec Verifier",
        "Safety & Guardrail Filter",
        "Ambiguity Resolver",
        "Episodic State Memory",
        "Synthetic Data Selector",
        "Transition Classifier",
        "Severity & Priority Triage",
        "Executive Report Synthesizer",
      ]
    : [
        "Планировщик шагов",
        "Визуальный навигатор координат",
        "Семантика и имена экранов",
        "Архитектор подцелей",
        "Детектор дефектов и сбоев",
        "Верификатор спецификаций (RAG)",
        "Контроль безопасности действий",
        "Разрешение неоднозначностей",
        "Эпизодическая память состояний",
        "Подбор тестовых данных",
        "Классификатор переходов",
        "Триаж критичности дефектов",
        "Синтез итогового отчёта",
      ];

  const westernModels = [
    "Google Gemma 4 (E4B / E2B / 26B)",
    "Mistral Ministral 3 (8B / 3B)",
    "Mistral Shieldstral 1.0",
    "Meta Llama 3.3",
    "IBM Granite 4.1",
    "Nomic Embed Text v2 MoE",
    "OmniParser v2 · SigLIP 2",
  ];

  const macTiers: TierItem[] = isEn
    ? [
        {
          ram: "16+ GB RAM",
          name: "Core Only",
          footprint: "0 GB on SSD · < 300 MB RAM",
          desc: "Fast algorithmic PUCT + Go-Explore engine and automated scenarios with zero neural weights loaded.",
          bullets: [
            "Instant startup on any 16 GB MacBook",
            "Live simulator mirror streaming to cloud",
            "Built-in 16 GB unified-memory guardrail",
          ],
        },
        {
          ram: "16–24 GB RAM",
          name: "Compact AI",
          footprint: "6.1 GB on SSD · ~6.8 GB RAM",
          desc: "Single multimodal Google Gemma 4 E4B model running natively on Apple Silicon Metal GPU.",
          bullets: [
            "Unlocks Hybrid and AI Only exploration modes",
            "Visual UI grounding & smart form filling",
            "Zero Docker or external Redis required",
          ],
        },
        {
          ram: "36–96+ GB RAM",
          name: "AI Only · 13 Roles",
          footprint: "24.1 GB on SSD · 11 models",
          desc: "Complete 13-role specialized pipeline in unified memory over an ultra-fast in-process bus.",
          bullets: [
            "All 13 cognitive AI roles active concurrently",
            "RAG spec verification & automatic defect triage",
            "1-click pairing via markov:// & macOS Keychain",
          ],
          featured: true,
        },
      ]
    : [
        {
          ram: "От 16 ГБ ОЗУ",
          name: "Только ядро",
          footprint: "0 ГБ на SSD · < 300 МБ ОЗУ",
          desc: "Быстрый алгоритмический движок и выполнение автосценариев без загрузки нейросетей.",
          bullets: [
            "Мгновенный старт на любом Mac с 16 ГБ памяти",
            "Прямая видео-трансляция симулятора в облако",
            "Встроенная защита macOS от перегрузки памяти",
          ],
        },
        {
          ram: "16–24 ГБ ОЗУ",
          name: "Компактный AI",
          footprint: "6.1 ГБ на SSD · ~6.8 ГБ ОЗУ",
          desc: "Одна мультимодальная модель Google Gemma 4 E4B с аппаратным ускорением Apple Metal GPU.",
          bullets: [
            "Открывает режимы «Гибридный» и «Только AI»",
            "Визуальное распознавание элементов и форм",
            "Работает без Docker и без внешнего Redis",
          ],
        },
        {
          ram: "36–96+ ГБ · Рекомендуется",
          name: "Только AI · 13 ролей",
          footprint: "24.1 ГБ на SSD · 11 моделей",
          desc: "Конвейер из 13 специализированных ролей в объединённой памяти через скоростную локальную шину.",
          bullets: [
            "Все 13 когнитивных ролей работают параллельно",
            "Сверка со спецификациями RAG и автотриаж багов",
            "Сопряжение в 1 клик по markov:// со Связкой ключей",
          ],
          featured: true,
        },
      ];

  const accentPalette = (a: FeatureItem["accent"]) => {
    if (a === "indigo") return { bg: lg.indigoTint, fg: lg.indigoText };
    if (a === "emerald") return { bg: lg.emeraldTint, fg: lg.emeraldText };
    if (a === "red") return { bg: lg.redTint, fg: lg.redText };
    return { bg: lg.blueTint, fg: lg.blueText };
  };

  return (
    <div
      style={{
        minHeight: "100dvh",
        background: lg.canvasBg,
        color: lg.textPrimary,
        position: "relative",
        overflowX: "hidden",
        fontFamily:
          '-apple-system, BlinkMacSystemFont, "SF Pro Display", "SF Pro Text", "Inter", system-ui, sans-serif',
      }}
    >
      {/* ── Behind-Window Ambient Liquid Glass Aurora Orbs (1:1 Figma Backdrop) ── */}
      <div
        aria-hidden="true"
        style={{
          position: "fixed",
          inset: 0,
          pointerEvents: "none",
          zIndex: 0,
          overflow: "hidden",
        }}
      >
        <div
          style={{
            position: "absolute",
            top: -160,
            left: "50%",
            transform: "translateX(-50%)",
            width: 980,
            height: 540,
            borderRadius: "50%",
            background: isDark
              ? "radial-gradient(circle, rgba(99, 102, 241, 0.27) 0%, rgba(56, 189, 248, 0.12) 45%, transparent 72%)"
              : "radial-gradient(circle, rgba(99, 102, 241, 0.18) 0%, rgba(56, 189, 248, 0.16) 48%, transparent 74%)",
            filter: "blur(44px)",
          }}
        />
        <div
          style={{
            position: "absolute",
            top: 340,
            left: "-10%",
            width: 620,
            height: 620,
            borderRadius: "50%",
            background: isDark
              ? "radial-gradient(circle, rgba(124, 58, 237, 0.20) 0%, transparent 70%)"
              : "radial-gradient(circle, rgba(56, 189, 248, 0.22) 0%, transparent 72%)",
            filter: "blur(56px)",
          }}
        />
        <div
          style={{
            position: "absolute",
            top: 420,
            right: "-8%",
            width: 640,
            height: 640,
            borderRadius: "50%",
            background: isDark
              ? "radial-gradient(circle, rgba(238, 52, 36, 0.17) 0%, transparent 70%)"
              : "radial-gradient(circle, rgba(238, 52, 36, 0.11) 0%, transparent 72%)",
            filter: "blur(60px)",
          }}
        />
      </div>

      {/* ── Floating Liquid Glass Capsule Header (`r=999`) ── */}
      <div
        style={{
          position: "sticky",
          top: 14,
          zIndex: 60,
          padding: "0 20px",
        }}
      >
        <header
          style={{
            maxWidth: 1160,
            margin: "0 auto",
            padding: "8px 10px 8px 16px",
            borderRadius: 999,
            background: lg.capsuleFill,
            backdropFilter: "blur(28px) saturate(180%)",
            WebkitBackdropFilter: "blur(28px) saturate(180%)",
            border: `1px solid ${lg.windowBorder}`,
            boxShadow: isDark
              ? "inset 0 1px 0 rgba(255,255,255,0.20), 0 14px 36px rgba(0,0,0,0.42)"
              : "inset 0 1px 0 rgba(255,255,255,0.95), 0 10px 28px rgba(15,23,42,0.08)",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 14,
            flexWrap: "wrap",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 26 }}>
            <a
              href="#top"
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 10,
                textDecoration: "none",
                color: lg.textPrimary,
              }}
            >
              <MarkovLogo size={32} logoUrl={branding.logoUrl} logoBackUrl={branding.logoBackUrl} />
              <span style={{ fontSize: 16.5, fontWeight: 700, letterSpacing: "-0.02em" }}>
                {brandName}
              </span>
              <span
                style={{
                  fontSize: 11,
                  fontWeight: 600,
                  padding: "2px 8px",
                  borderRadius: 999,
                  background: isDark ? "rgba(255,255,255,0.08)" : "rgba(15,23,42,0.06)",
                  color: lg.textSecondary,
                }}
              >
                {APP_VERSION_LABEL}
              </span>
            </a>

            <nav
              className="ta-landing-nav"
              aria-label={isEn ? "Primary navigation" : "Навигация"}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 20,
                fontSize: 13,
                fontWeight: 500,
              }}
            >
              <a href="#capabilities" className="ta-landing-nav-link" style={{ color: lg.textSecondary }}>
                {isEn ? "Capabilities" : "Возможности"}
              </a>
              <a href="#architecture" className="ta-landing-nav-link" style={{ color: lg.textSecondary }}>
                {isEn ? "13 AI Roles" : "13 ролей AI"}
              </a>
              <a href="#macos" className="ta-landing-nav-link" style={{ color: lg.textSecondary }}>
                {isEn ? "macOS Client" : "Клиент macOS"}
              </a>
              <a href="#deployment" className="ta-landing-nav-link" style={{ color: lg.textSecondary }}>
                {isEn ? "Deployment" : "Развёртывание"}
              </a>
            </nav>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <div
              className="ta-login-toolbar"
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 2,
                padding: "2px 4px",
                borderRadius: 999,
                background: isDark ? "rgba(10, 13, 22, 0.44)" : "rgba(15, 23, 42, 0.05)",
                border: `1px solid ${lg.hairline}`,
              }}
            >
              <LanguageSwitcher compact />
              <span
                aria-hidden="true"
                style={{
                  width: 1,
                  height: 14,
                  background: lg.hairline,
                  display: "inline-block",
                }}
              />
              <ThemeSwitcher compact />
            </div>

            <button
              type="button"
              onClick={openConsole}
              style={{
                appearance: "none",
                border: "1px solid rgba(255,255,255,0.24)",
                background: lg.red,
                color: "#FFFFFF",
                height: 34,
                padding: "0 16px",
                borderRadius: 999,
                fontSize: 13,
                fontWeight: 600,
                cursor: "pointer",
                display: "inline-flex",
                alignItems: "center",
                gap: 7,
                boxShadow: "inset 0 1px 0 rgba(255,255,255,0.28), 0 4px 14px rgba(238, 52, 36, 0.34)",
              }}
            >
              <span>{primaryActionLabel}</span>
              <ArrowRightOutlined style={{ fontSize: 11 }} />
            </button>
          </div>
        </header>
      </div>

      <main id="top" style={{ position: "relative", zIndex: 1 }}>
        {/* ── Hero Section ── */}
        <section
          style={{
            maxWidth: 1160,
            margin: "0 auto",
            padding: "54px 24px 44px",
            textAlign: "center",
          }}
        >
          {/* Top Liquid Glass Capsule Tag */}
          <div
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 8,
              padding: "6px 15px",
              borderRadius: 999,
              background: lg.capsuleFill,
              backdropFilter: "blur(18px)",
              WebkitBackdropFilter: "blur(18px)",
              border: `1px solid ${lg.cardBorder}`,
              boxShadow: "inset 0 1px 0 rgba(255,255,255,0.22)",
              fontSize: 12.5,
              fontWeight: 600,
              color: lg.textSecondary,
              marginBottom: 24,
            }}
          >
            <span
              style={{
                width: 8,
                height: 8,
                borderRadius: "50%",
                background: lg.emerald,
                boxShadow: `0 0 10px ${lg.emerald}`,
                display: "inline-block",
              }}
            />
            <span>
              {isEn
                ? "Autonomous AI Mobile Testing · iOS & Android · macOS 27.3 Liquid Glass"
                : "Автономное AI-тестирование iOS и Android · macOS 27.3 Liquid Glass"}
            </span>
          </div>

          <h1
            style={{
              maxWidth: 920,
              margin: "0 auto 18px",
              fontSize: "clamp(32px, 4.5vw, 56px)",
              lineHeight: 1.1,
              letterSpacing: "-0.03em",
              fontWeight: 800,
              color: lg.textPrimary,
            }}
          >
            {isEn
              ? "The autonomous AI agent that explores mobile apps like a live engineer"
              : "Автономный AI-агент, который исследует мобильные приложения как живой инженер"}
          </h1>

          <p
            style={{
              maxWidth: 740,
              margin: "0 auto 32px",
              fontSize: "clamp(15.5px, 1.45vw, 18.5px)",
              lineHeight: 1.55,
              color: lg.textSecondary,
            }}
          >
            {isEn
              ? "Builds a live screen graph, runs visual scenarios with vault credentials, streams simulator video in real time, and checks compliance against your specs at up to 1 second per step."
              : "Строит живой граф экранов и переходов, проходит сложные сценарии с тестовыми данными, транслирует видео симулятора в реальном времени и сверяет приложение с ТЗ со скоростью до 1 секунды на шаг."}
          </p>

          {/* Hero Capsule CTAs (matching Figma `MarkovCapsuleButton`) */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: 12,
              flexWrap: "wrap",
              marginBottom: 48,
            }}
          >
            <button
              type="button"
              onClick={openConsole}
              style={{
                appearance: "none",
                border: "1px solid rgba(255,255,255,0.28)",
                background: lg.red,
                color: "#FFFFFF",
                height: 46,
                padding: "0 26px",
                borderRadius: 999,
                fontSize: 15,
                fontWeight: 600,
                cursor: "pointer",
                display: "inline-flex",
                alignItems: "center",
                gap: 9,
                boxShadow:
                  "inset 0 1px 0 rgba(255,255,255,0.32), 0 10px 28px rgba(238, 52, 36, 0.36)",
              }}
            >
              <RocketOutlined />
              <span>
                {isAuthed
                  ? isEn
                    ? "Open Web App"
                    : "Открыть веб-приложение"
                  : isEn
                  ? "Launch Web App"
                  : "Открыть веб-приложение"}
              </span>
            </button>

            <a
              href={DOWNLOAD_MACOS_URL}
              style={{
                textDecoration: "none",
                color: lg.textPrimary,
                background: lg.capsuleFill,
                backdropFilter: "blur(22px) saturate(170%)",
                WebkitBackdropFilter: "blur(22px) saturate(170%)",
                border: `1px solid ${lg.windowBorder}`,
                boxShadow: isDark
                  ? "inset 0 1px 0 rgba(255,255,255,0.18), 0 8px 24px rgba(0,0,0,0.28)"
                  : "inset 0 1px 0 rgba(255,255,255,0.95), 0 8px 22px rgba(15,23,42,0.08)",
                height: 46,
                padding: "0 24px",
                borderRadius: 999,
                fontSize: 15,
                fontWeight: 600,
                display: "inline-flex",
                alignItems: "center",
                gap: 9,
              }}
            >
              <AppleOutlined />
              <span>
                {isEn
                  ? "Download MarkovAgent for macOS (arm64)"
                  : "Скачать MarkovAgent для macOS (arm64)"}
              </span>
            </a>
          </div>

          {/* ── Interactive 1:1 Figma macOS 27.3 Liquid Glass Window Replica ── */}
          <div
            style={{
              maxWidth: 1020,
              margin: "0 auto",
              padding: 12,
              borderRadius: 24,
              background: lg.windowFill,
              backdropFilter: "blur(34px) saturate(180%)",
              WebkitBackdropFilter: "blur(34px) saturate(180%)",
              border: `1px solid ${lg.windowBorder}`,
              boxShadow: lg.windowOuterShadow,
              textAlign: "left",
            }}
          >
            <div className="ta-lg-macos-shell">
              {/* Floating Left Translucent Sidebar (`r=14`, traffic lights inside!) */}
              <aside
                style={{
                  borderRadius: 14,
                  padding: "14px 12px",
                  background: lg.sidebarFill,
                  border: `1px solid ${lg.cardBorder}`,
                  boxShadow: isDark
                    ? "inset 0 1px 0 rgba(255,255,255,0.14)"
                    : "inset 0 1px 0 rgba(255,255,255,0.85)",
                  display: "flex",
                  flexDirection: "column",
                  justifyContent: "space-between",
                  gap: 18,
                }}
              >
                <div>
                  {/* Traffic lights inside floating sidebar (1:1 Figma) */}
                  <div style={{ display: "flex", alignItems: "center", gap: 7, padding: "2px 4px 14px" }}>
                    <span style={{ width: 11, height: 11, borderRadius: "50%", background: "#FF5F57", display: "inline-block" }} />
                    <span style={{ width: 11, height: 11, borderRadius: "50%", background: "#FEBC2E", display: "inline-block" }} />
                    <span style={{ width: 11, height: 11, borderRadius: "50%", background: "#28C840", display: "inline-block" }} />
                  </div>

                  {/* Brand Lockup inside sidebar */}
                  <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "0 4px 16px" }}>
                    <MarkovLogo size={32} logoUrl={branding.logoUrl} logoBackUrl={branding.logoBackUrl} />
                    <div>
                      <div style={{ fontSize: 13.5, fontWeight: 700, lineHeight: 1.2 }}>
                        {isEn ? "Markov Agent" : "Марков Агент"}
                      </div>
                      <div style={{ fontSize: 11, color: lg.textTertiary, marginTop: 2 }}>
                        macOS 27.3 · {APP_VERSION_LABEL}
                      </div>
                    </div>
                  </div>

                  {/* Interactive Sidebar Tabs */}
                  <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                    {(
                      [
                        {
                          key: "connection" as const,
                          icon: <SwapOutlined />,
                          label: isEn ? "Connection" : "Подключение",
                          badge: null,
                        },
                        {
                          key: "models" as const,
                          icon: <ControlOutlined />,
                          label: isEn ? "Mode & Models" : "Режим и модели",
                          badge: "11",
                        },
                        {
                          key: "simulators" as const,
                          icon: <MobileOutlined />,
                          label: isEn ? "Simulators" : "Симуляторы",
                          badge: "42",
                        },
                        {
                          key: "live" as const,
                          icon: <CodeOutlined />,
                          label: isEn ? "Live Run Trace" : "Живой прогон",
                          badge: "13",
                        },
                      ] as const
                    ).map((item) => {
                      const active = heroTab === item.key;
                      return (
                        <button
                          key={item.key}
                          type="button"
                          onClick={() => setHeroTab(item.key)}
                          style={{
                            appearance: "none",
                            width: "100%",
                            padding: "8px 10px",
                            borderRadius: 9,
                            border: active
                              ? `1px solid ${lg.sidebarSelectedBorder}`
                              : "1px solid transparent",
                            background: active ? lg.sidebarSelectedFill : "transparent",
                            color: active ? lg.textPrimary : lg.textSecondary,
                            fontSize: 12.5,
                            fontWeight: active ? 600 : 500,
                            cursor: "pointer",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "space-between",
                            gap: 8,
                            textAlign: "left",
                            transition: "background 0.15s ease, border-color 0.15s ease",
                          }}
                        >
                          <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                            <span style={{ color: active ? lg.blueText : lg.textTertiary }}>
                              {item.icon}
                            </span>
                            <span>{item.label}</span>
                          </span>
                          {item.badge && (
                            <span
                              style={{
                                fontSize: 10.5,
                                fontWeight: 700,
                                padding: "1px 7px",
                                borderRadius: 999,
                                background: isDark ? "rgba(255,255,255,0.09)" : "rgba(15,23,42,0.07)",
                                color: lg.textSecondary,
                              }}
                            >
                              {item.badge}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Bottom Hardware Status Footer (1:1 Figma) */}
                <div
                  style={{
                    padding: "10px 6px 2px",
                    borderTop: `1px solid ${lg.hairline}`,
                    fontSize: 11.5,
                  }}
                >
                  <div style={{ fontWeight: 600, color: lg.textPrimary }}>
                    {isEn ? "Apple M-Series · 96 GB RAM" : "Apple M-Series · 96 ГБ ОЗУ"}
                  </div>
                  <div style={{ color: lg.emeraldText, fontSize: 11, marginTop: 2, fontWeight: 500 }}>
                    {isEn ? "Xcode 27.3 · Metal GPU Ready" : "Xcode 27.3 · Metal GPU готов"}
                  </div>
                </div>
              </aside>

              {/* Right Content Canvas of the Liquid Glass Window */}
              <div style={{ padding: "8px 12px 10px", display: "flex", flexDirection: "column", gap: 14 }}>
                {/* Unified Window Header + Top-Right Status Capsule */}
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 12,
                    flexWrap: "wrap",
                  }}
                >
                  <div style={{ fontSize: 17, fontWeight: 700, letterSpacing: "-0.01em" }}>
                    {heroTab === "models"
                      ? isEn
                        ? "Mode & Models"
                        : "Режим и модели"
                      : heroTab === "connection"
                      ? isEn
                        ? "Connection"
                        : "Подключение"
                      : heroTab === "simulators"
                      ? isEn
                        ? "Simulators & Streaming"
                        : "Симуляторы и трансляция"
                      : isEn
                      ? "Live Exploration · 13 Roles"
                      : "Живой прогон · 13 ролей"}
                  </div>

                  {/* Unified Status Capsule (`● В сети · 14 мс | 0,86 сек/шаг`) */}
                  <div
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 10,
                      padding: "4px 6px 4px 12px",
                      borderRadius: 999,
                      background: lg.capsuleFill,
                      border: `1px solid ${lg.cardBorder}`,
                      fontSize: 12,
                      fontWeight: 600,
                    }}
                  >
                    <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                      <span
                        style={{
                          width: 7,
                          height: 7,
                          borderRadius: "50%",
                          background: lg.emerald,
                          display: "inline-block",
                        }}
                      />
                      <span>{isEn ? "Online · 14 ms" : "В сети · 14 мс"}</span>
                    </span>
                    <span
                      style={{
                        padding: "3px 10px",
                        borderRadius: 999,
                        background: isDark ? "rgba(255,255,255,0.09)" : "rgba(15,23,42,0.07)",
                        color: lg.textSecondary,
                        fontSize: 11.5,
                      }}
                    >
                      {isEn ? "0.86 sec / step" : "0,86 сек / шаг"}
                    </span>
                  </div>
                </div>

                {/* Tab Content 1: Mode & Models (1:1 Figma Screen 03!) */}
                {heroTab === "models" && (
                  <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                    {/* Multi-segment Unified Memory Bar */}
                    <div
                      style={{
                        padding: "12px 15px",
                        borderRadius: 12,
                        background: lg.cardElevatedFill,
                        border: `1px solid ${lg.cardBorder}`,
                      }}
                    >
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          gap: 8,
                          flexWrap: "wrap",
                          fontSize: 12.5,
                          marginBottom: 8,
                        }}
                      >
                        <span style={{ fontWeight: 600 }}>
                          {isEn ? "Unified Memory: 96 GB RAM" : "Объединённая память: 96 ГБ ОЗУ"}
                        </span>
                        <span style={{ fontSize: 11.5, color: lg.textSecondary }}>
                          {isEn
                            ? "SSD: 412 GB free · 11 models (24.1 GB)"
                            : "Диск SSD: свободно 412 ГБ · 11 моделей (24.1 ГБ)"}
                        </span>
                      </div>
                      <div
                        style={{
                          height: 8,
                          borderRadius: 999,
                          background: isDark ? "rgba(255,255,255,0.08)" : "rgba(15,23,42,0.08)",
                          overflow: "hidden",
                          display: "flex",
                          gap: 2,
                          marginBottom: 8,
                        }}
                      >
                        <div style={{ width: "36%", background: isDark ? "rgba(148,163,184,0.55)" : "rgba(100,116,139,0.5)" }} />
                        <div style={{ width: "22%", background: lg.indigoFill }} />
                        <div style={{ width: "5%", background: lg.blueFill }} />
                      </div>
                      <div style={{ display: "flex", gap: 16, flexWrap: "wrap", fontSize: 11, color: lg.textSecondary }}>
                        <span>● {isEn ? "macOS & Xcode · 34.2 GB" : "macOS и Xcode · 34.2 ГБ"}</span>
                        <span style={{ color: lg.indigoText }}>
                          ● {isEn ? "Active Metal AI Buffer · 18.4 GB" : "Буфер активных моделей Metal · 18.4 ГБ"}
                        </span>
                        <span style={{ color: lg.blueText }}>
                          ● {isEn ? "Agent Core · 0.28 GB" : "Ядро агента · 0.28 ГБ"}
                        </span>
                      </div>
                    </div>

                    {/* 3-Column Tier Cards inside Window (1:1 Figma Screen 03) */}
                    <div className="ta-lg-window-tiers">
                      {[
                        {
                          title: isEn ? "Core Only" : "Только ядро",
                          sub: isEn ? "16+ GB RAM" : "От 16 ГБ ОЗУ",
                          body: isEn
                            ? "Fast algorithmic engine & scenarios with zero neural nets."
                            : "Быстрый алгоритмический движок и автосценарии без нейросетей.",
                          foot: isEn ? "0 GB SSD · < 300 MB RAM" : "0 ГБ на SSD · < 300 МБ ОЗУ",
                          selected: false,
                        },
                        {
                          title: isEn ? "Compact AI" : "Компактный AI",
                          sub: isEn ? "16–24 GB RAM" : "16–24 ГБ ОЗУ",
                          body: isEn
                            ? "Single multimodal Google Gemma 4 model on Metal GPU."
                            : "Одна мультимодальная модель Google Gemma 4 на Metal GPU.",
                          foot: isEn ? "6.1 GB SSD · ~6.8 GB RAM" : "6.1 ГБ на SSD · ~6.8 ГБ ОЗУ",
                          selected: false,
                        },
                        {
                          title: isEn ? "AI Only · 13 Roles" : "Только AI · 13 ролей",
                          sub: isEn ? "36–96+ GB · Recommended" : "36–96+ ГБ · Рекомендуется",
                          body: isEn
                            ? "Complete 13-role specialized pipeline in unified memory."
                            : "Конвейер 13 специализированных ролей в памяти для глубокого тестирования.",
                          foot: isEn ? "24.1 GB SSD · 11 models" : "24.1 ГБ на SSD · 11 моделей",
                          selected: true,
                        },
                      ].map((c) => (
                        <div
                          key={c.title}
                          style={{
                            padding: "12px 13px",
                            borderRadius: 12,
                            background: c.selected ? lg.indigoTint : lg.cardElevatedFill,
                            border: c.selected
                              ? `1.5px solid ${lg.indigoFill}`
                              : `1px solid ${lg.cardBorder}`,
                            display: "flex",
                            flexDirection: "column",
                            justifyContent: "space-between",
                            gap: 6,
                          }}
                        >
                          <div>
                            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                              <span style={{ fontSize: 13, fontWeight: 700 }}>{c.title}</span>
                              {c.selected ? (
                                <CheckCircleFilled style={{ color: lg.indigoText, fontSize: 14 }} />
                              ) : (
                                <span
                                  style={{
                                    width: 13,
                                    height: 13,
                                    borderRadius: "50%",
                                    border: `1.5px solid ${lg.textTertiary}`,
                                    display: "inline-block",
                                  }}
                                />
                              )}
                            </div>
                            <div
                              style={{
                                fontSize: 11,
                                fontWeight: 600,
                                color: c.selected ? lg.indigoText : lg.textSecondary,
                                marginTop: 2,
                              }}
                            >
                              {c.sub}
                            </div>
                            <div style={{ fontSize: 11.5, color: lg.textSecondary, marginTop: 6, lineHeight: 1.4 }}>
                              {c.body}
                            </div>
                          </div>
                          <div style={{ fontSize: 11, fontWeight: 600, color: lg.textPrimary, marginTop: 4 }}>
                            {c.foot}
                          </div>
                        </div>
                      ))}
                    </div>

                    {/* Local GGUF Models List (`Готово · Metal` pills) */}
                    <div
                      style={{
                        borderRadius: 12,
                        background: lg.cardElevatedFill,
                        border: `1px solid ${lg.cardBorder}`,
                        overflow: "hidden",
                      }}
                    >
                      {[
                        {
                          name: "Google Gemma 4 E4B + E2B Vision",
                          role: isEn
                            ? "Step planning, outcome evaluation & reflection · 10.4 GB"
                            : "Планирование шагов, оценка результата и рефлексия · 10.4 ГБ",
                        },
                        {
                          name: "Mistral Ministral 3 8B + 3B Vision",
                          role: isEn
                            ? "Visual UI coordinate grounding & tap verification · 9.0 GB"
                            : "Визуальное наведение на элементы экрана и проверка нажатий · 9.0 ГБ",
                        },
                        {
                          name: "Mistral Shieldstral 1.0 & IBM Granite 4.1",
                          role: isEn
                            ? "Action safety guardrails & subgoal synthesis · 4.2 GB"
                            : "Контроль безопасности действий и уточнение подцелей · 4.2 ГБ",
                        },
                      ].map((m, i) => (
                        <div
                          key={m.name}
                          style={{
                            padding: "9px 14px",
                            borderTop: i === 0 ? "none" : `1px solid ${lg.hairline}`,
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "space-between",
                            gap: 12,
                            flexWrap: "wrap",
                          }}
                        >
                          <div>
                            <div style={{ fontSize: 12.5, fontWeight: 600 }}>{m.name}</div>
                            <div style={{ fontSize: 11, color: lg.textSecondary }}>{m.role}</div>
                          </div>
                          <span
                            style={{
                              fontSize: 11,
                              fontWeight: 600,
                              padding: "3px 10px",
                              borderRadius: 999,
                              background: lg.emeraldTint,
                              color: lg.emeraldText,
                              border: `1px solid ${lg.emerald}44`,
                            }}
                          >
                            {isEn ? "Ready · Metal" : "Готово · Metal"}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Tab Content 2: Connection (1:1 Figma Screen 01!) */}
                {heroTab === "connection" && (
                  <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                    <div
                      style={{
                        padding: "12px 16px",
                        borderRadius: 12,
                        background: lg.emeraldTint,
                        border: `1px solid ${lg.emerald}88`,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: 12,
                        flexWrap: "wrap",
                      }}
                    >
                      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                        <CheckCircleFilled style={{ color: lg.emeraldText, fontSize: 17 }} />
                        <div>
                          <div style={{ fontSize: 13, fontWeight: 600 }}>
                            {isEn
                              ? "Paired with workspace “Markov Mobile QA”"
                              : "Сопряжено с пространством «Марков QA»"}
                          </div>
                          <div style={{ fontSize: 11.5, color: lg.textSecondary }}>
                            {isEn
                              ? "In-memory local bus · latency 14 ms · zero inbound ports"
                              : "Локальная шина в памяти · отклик 14 мс · без открытия входящих портов"}
                          </div>
                        </div>
                      </div>
                      <span
                        style={{
                          fontSize: 11.5,
                          fontWeight: 600,
                          padding: "4px 12px",
                          borderRadius: 999,
                          background: lg.capsuleFill,
                          border: `1px solid ${lg.cardBorder}`,
                        }}
                      >
                        markov://connect
                      </span>
                    </div>

                    <div
                      style={{
                        borderRadius: 12,
                        background: lg.cardElevatedFill,
                        border: `1px solid ${lg.cardBorder}`,
                        overflow: "hidden",
                      }}
                    >
                      {[
                        {
                          label: isEn ? "Platform Contour" : "Контур платформы",
                          sub: isEn ? "Cloud control plane or private enterprise contour" : "Облачный контур Markov Cloud или закрытый сервер компании",
                          right: (
                            <span
                              style={{
                                fontSize: 11.5,
                                fontWeight: 600,
                                padding: "4px 12px",
                                borderRadius: 999,
                                background: lg.insetFieldFill,
                                border: `1px solid ${lg.cardBorder}`,
                              }}
                            >
                              Markov Cloud
                            </span>
                          ),
                        },
                        {
                          label: isEn ? "API Server Endpoint" : "Адрес сервера API",
                          sub: isEn ? "Configured automatically on 1-click pairing" : "Заполняется автоматически при привязке в 1 клик",
                          right: (
                            <code
                              style={{
                                fontSize: 12,
                                padding: "4px 10px",
                                borderRadius: 8,
                                background: lg.insetFieldFill,
                                border: `1px solid ${lg.cardBorder}`,
                              }}
                            >
                              https://api.markovagent.app
                            </code>
                          ),
                        },
                        {
                          label: isEn ? "Node Access Key" : "Ключ доступа узла",
                          sub: isEn ? "Encrypted in macOS System Keychain" : "Зашифрован в системной Связке ключей macOS",
                          right: (
                            <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                              <span
                                style={{
                                  fontSize: 11,
                                  fontWeight: 600,
                                  padding: "3px 9px",
                                  borderRadius: 999,
                                  background: lg.blueTint,
                                  color: lg.blueText,
                                }}
                              >
                                <LockFilled /> Keychain
                              </span>
                              <code style={{ fontSize: 12, color: lg.textSecondary }}>
                                mkv_live_••••••••8a4c
                              </code>
                            </span>
                          ),
                        },
                      ].map((row, idx) => (
                        <div
                          key={row.label}
                          style={{
                            padding: "12px 16px",
                            borderTop: idx === 0 ? "none" : `1px solid ${lg.hairline}`,
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "space-between",
                            gap: 12,
                            flexWrap: "wrap",
                          }}
                        >
                          <div>
                            <div style={{ fontSize: 13, fontWeight: 600 }}>{row.label}</div>
                            <div style={{ fontSize: 11.5, color: lg.textSecondary }}>{row.sub}</div>
                          </div>
                          {row.right}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Tab Content 3: Live 13-Role Run Trace */}
                {heroTab === "live" && (
                  <div className="ta-landing-preview-grid" style={{ gap: 12 }}>
                    <div
                      style={{
                        padding: 14,
                        borderRadius: 12,
                        background: lg.cardElevatedFill,
                        border: `1px solid ${lg.cardBorder}`,
                        display: "flex",
                        flexDirection: "column",
                        gap: 8,
                      }}
                    >
                      <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: "0.05em", textTransform: "uppercase", color: lg.textTertiary }}>
                        {isEn ? "Discovered Screen Graph" : "Граф найденных экранов"}
                      </div>
                      {(isEn
                        ? [
                            { title: "01 · Stand Sign-In", meta: "Vault credentials applied", active: false },
                            { title: "02 · Accounts Overview", meta: "14 UI nodes indexed", active: false },
                            { title: "03 · Internal Transfer · 1 000 ₽", meta: "Positive source balance verified", active: true },
                            { title: "04 · Receipt & Spec Check", meta: "RAG PRD §4.2 verified", active: false },
                          ]
                        : [
                            { title: "01 · Авторизация стенда", meta: "Данные подставлены из хранилища", active: false },
                            { title: "02 · Главный экран и счета", meta: "Размечено 14 интерактивных узлов", active: false },
                            { title: "03 · Перевод между счетами · 1 000 ₽", meta: "Проверен положительный баланс списания", active: true },
                            { title: "04 · Чек и сверка с ТЗ", meta: "Проверен раздел §4.2 спецификации", active: false },
                          ]
                      ).map((n) => (
                        <div
                          key={n.title}
                          style={{
                            padding: "8px 11px",
                            borderRadius: 10,
                            background: n.active ? lg.indigoTint : lg.insetFieldFill,
                            border: `1px solid ${n.active ? lg.indigoFill : lg.hairline}`,
                          }}
                        >
                          <div style={{ fontSize: 12.5, fontWeight: 600 }}>{n.title}</div>
                          <div style={{ fontSize: 11, color: lg.textSecondary }}>{n.meta}</div>
                        </div>
                      ))}
                    </div>

                    <div
                      style={{
                        padding: 14,
                        borderRadius: 12,
                        background: lg.cardElevatedFill,
                        border: `1px solid ${lg.cardBorder}`,
                        display: "flex",
                        flexDirection: "column",
                        gap: 8,
                      }}
                    >
                      <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: "0.05em", textTransform: "uppercase", color: lg.textTertiary }}>
                        {isEn ? "13-Role Pipeline Decisions" : "Решения конвейера 13 ролей"}
                      </div>
                      {(isEn
                        ? [
                            { role: "PLANNER · Gemma 4", msg: "Selected amount field & confirm transfer CTA" },
                            { role: "GROUNDER · OmniParser v2", msg: "Tap coordinates (196, 612) verified" },
                            { role: "SAFETY · Shieldstral 1.0", msg: "Approved within sandbox contour policy" },
                            { role: "RAG · Ministral 3 8B", msg: "Zero commission matches specification" },
                          ]
                        : [
                            { role: "ПЛАНИРОВЩИК · Gemma 4", msg: "Выбран ввод суммы 1 000 ₽ и подтверждение" },
                            { role: "НАВИГАТОР · OmniParser v2", msg: "Координаты нажатия (196, 612) подтверждены" },
                            { role: "БЕЗОПАСНОСТЬ · Shieldstral", msg: "Действие разрешено политикой контура" },
                            { role: "RAG-КОНТРОЛЬ · Ministral 3", msg: "Комиссия 0 ₽ соответствует спецификации" },
                          ]
                      ).map((d) => (
                        <div
                          key={d.role}
                          style={{
                            padding: "8px 11px",
                            borderRadius: 10,
                            background: lg.insetFieldFill,
                            border: `1px solid ${lg.hairline}`,
                          }}
                        >
                          <div style={{ fontSize: 10.5, fontWeight: 700, color: lg.indigoText }}>{d.role}</div>
                          <div style={{ fontSize: 12, marginTop: 2 }}>{d.msg}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Tab Content 4: Simulators */}
                {heroTab === "simulators" && (
                  <div
                    style={{
                      borderRadius: 12,
                      background: lg.cardElevatedFill,
                      border: `1px solid ${lg.cardBorder}`,
                      overflow: "hidden",
                    }}
                  >
                    {[
                      {
                        name: "iPhone 17 Pro · iOS 27.2",
                        sub: "CoreSimulator · ScreenCaptureKit 60 FPS Direct Stream",
                        state: isEn ? "Booted · Active" : "Запущен · Активен",
                        live: true,
                      },
                      {
                        name: "iPhone 17 · iOS 27.2",
                        sub: "Standby Clone Pool · Hot Snapshot Ready",
                        state: isEn ? "Warm Standby" : "Горячий резерв",
                        live: false,
                      },
                      {
                        name: "Pixel 9 Pro · Android 16 (API 36)",
                        sub: "arm64-v8a · ADB & UIAutomator2 Bridge",
                        state: isEn ? "Available" : "Готов к запуску",
                        live: false,
                      },
                    ].map((sim, idx) => (
                      <div
                        key={sim.name}
                        style={{
                          padding: "12px 16px",
                          borderTop: idx === 0 ? "none" : `1px solid ${lg.hairline}`,
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          gap: 12,
                          flexWrap: "wrap",
                        }}
                      >
                        <div>
                          <div style={{ fontSize: 13, fontWeight: 600 }}>{sim.name}</div>
                          <div style={{ fontSize: 11.5, color: lg.textSecondary }}>{sim.sub}</div>
                        </div>
                        <span
                          style={{
                            fontSize: 11,
                            fontWeight: 600,
                            padding: "3px 10px",
                            borderRadius: 999,
                            background: sim.live ? lg.emeraldTint : lg.insetFieldFill,
                            color: sim.live ? lg.emeraldText : lg.textSecondary,
                          }}
                        >
                          {sim.state}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* 4 Liquid Glass Metric Cards */}
          <div className="ta-landing-metrics-grid" style={{ maxWidth: 1020, margin: "24px auto 0" }}>
            {metrics.map((m) => (
              <div
                key={m.value}
                style={{
                  ...glassCardStyle,
                  padding: "18px 20px",
                  textAlign: "left",
                }}
              >
                <div
                  style={{
                    fontSize: 26,
                    fontWeight: 800,
                    letterSpacing: "-0.02em",
                    color: m.accent,
                    marginBottom: 6,
                  }}
                >
                  {m.value}
                </div>
                <div style={{ fontSize: 12.5, lineHeight: 1.45, color: lg.textSecondary }}>
                  {m.label}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* ── Capabilities Liquid Glass Bento Grid ── */}
        <section
          id="capabilities"
          style={{
            maxWidth: 1160,
            margin: "0 auto",
            padding: "60px 24px",
          }}
        >
          <div style={{ textAlign: "center", maxWidth: 720, margin: "0 auto 42px" }}>
            <div
              style={{
                fontSize: 11.5,
                fontWeight: 700,
                letterSpacing: "0.08em",
                textTransform: "uppercase",
                color: lg.indigoText,
                marginBottom: 8,
              }}
            >
              {isEn ? "PLATFORM CAPABILITIES" : "ВОЗМОЖНОСТИ ПЛАТФОРМЫ"}
            </div>
            <h2
              style={{
                margin: "0 0 12px",
                fontSize: "clamp(26px, 3.2vw, 38px)",
                letterSpacing: "-0.02em",
                fontWeight: 800,
              }}
            >
              {isEn
                ? "Complete autonomous testing cycle for any mobile build"
                : "Полный цикл автономного тестирования мобильных приложений"}
            </h2>
            <p style={{ margin: 0, fontSize: 16, color: lg.textSecondary }}>
              {isEn
                ? "Behaves consistently on banking SuperApps, marketplaces, media players, messengers, and any custom .app or .apk."
                : "Одинаково уверенно обходит банковские супераппы, маркетплейсы, медиасервисы и любые пользовательские сборки .app и .apk."}
            </p>
          </div>

          <div className="ta-landing-bento-grid">
            {features.map((f) => {
              const pal = accentPalette(f.accent);
              return (
                <div
                  key={f.title}
                  style={{
                    ...glassCardStyle,
                    padding: 24,
                    display: "flex",
                    flexDirection: "column",
                    gap: 12,
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                    <span
                      style={{
                        width: 40,
                        height: 40,
                        borderRadius: 11,
                        display: "inline-flex",
                        alignItems: "center",
                        justifyContent: "center",
                        fontSize: 19,
                        background: pal.bg,
                        color: pal.fg,
                      }}
                    >
                      {f.icon}
                    </span>
                    <span
                      style={{
                        fontSize: 11,
                        fontWeight: 600,
                        padding: "3px 10px",
                        borderRadius: 999,
                        background: lg.insetFieldFill,
                        border: `1px solid ${lg.hairline}`,
                        color: lg.textSecondary,
                      }}
                    >
                      {f.badge}
                    </span>
                  </div>
                  <h3 style={{ margin: "4px 0 0", fontSize: 17.5, fontWeight: 700 }}>{f.title}</h3>
                  <p style={{ margin: 0, fontSize: 13.8, lineHeight: 1.55, color: lg.textSecondary }}>
                    {f.desc}
                  </p>
                </div>
              );
            })}
          </div>
        </section>

        {/* ── 13 Specialized AI Roles Section ── */}
        <section
          id="architecture"
          style={{
            maxWidth: 1160,
            margin: "0 auto",
            padding: "36px 24px 60px",
          }}
        >
          <div
            style={{
              ...glassCardStyle,
              borderRadius: 24,
              padding: "38px 32px",
            }}
          >
            <div style={{ maxWidth: 780, marginBottom: 26 }}>
              <span
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 6,
                  fontSize: 11.5,
                  fontWeight: 700,
                  padding: "4px 12px",
                  borderRadius: 999,
                  background: lg.indigoTint,
                  color: lg.indigoText,
                  border: `1px solid ${lg.indigoFill}55`,
                  marginBottom: 12,
                }}
              >
                <ThunderboltFilled />
                <span>
                  {isEn
                    ? "AI Only Mode · 1 Role = 1 Specialized Agent"
                    : "Режим «Только AI» · одна роль — один специализированный агент"}
                </span>
              </span>
              <h2 style={{ margin: "0 0 10px", fontSize: "clamp(24px, 3vw, 34px)", fontWeight: 800, letterSpacing: "-0.02em" }}>
                {isEn
                  ? "13-Role Multi-Agent Pipeline on a Verified Western Model Stack"
                  : "Конвейер из 13 специализированных ролей на западном стеке моделей"}
              </h2>
              <p style={{ margin: 0, fontSize: 15, lineHeight: 1.55, color: lg.textSecondary }}>
                {isEn
                  ? "Perception, planning, coordinate grounding, safety guardrails, and RAG compliance are decoupled into 13 dedicated agents communicating over a zero-latency memory bus."
                  : "Восприятие экрана, планирование, расчёт координат нажатия, контроль безопасности и сверка с ТЗ разделены между 13 независимыми агентами с гибким распределением моделей в интерфейсе."}
              </p>
            </div>

            <div style={{ display: "flex", flexWrap: "wrap", gap: 9, marginBottom: 26 }}>
              {aiRoles.map((role, idx) => (
                <span
                  key={role}
                  style={{
                    padding: "8px 13px",
                    borderRadius: 11,
                    background: lg.cardElevatedFill,
                    border: `1px solid ${lg.cardBorder}`,
                    fontSize: 12.8,
                    fontWeight: 500,
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 8,
                  }}
                >
                  <span style={{ fontSize: 11, fontWeight: 700, color: lg.indigoText }}>
                    {String(idx + 1).padStart(2, "0")}
                  </span>
                  <span>{role}</span>
                </span>
              ))}
            </div>

            <div
              style={{
                paddingTop: 18,
                borderTop: `1px solid ${lg.hairline}`,
                display: "flex",
                alignItems: "center",
                gap: 8,
                flexWrap: "wrap",
              }}
            >
              <span style={{ fontSize: 12, fontWeight: 700, color: lg.textSecondary, marginRight: 6 }}>
                {isEn ? "Verified open-weight lineup:" : "Поддерживаемый стек моделей:"}
              </span>
              {westernModels.map((m) => (
                <span
                  key={m}
                  style={{
                    fontSize: 11.5,
                    fontWeight: 600,
                    padding: "4px 11px",
                    borderRadius: 999,
                    background: lg.emeraldTint,
                    color: lg.emeraldText,
                  }}
                >
                  {m}
                </span>
              ))}
            </div>
          </div>
        </section>

        {/* ── Native macOS 27.3 Liquid Glass Client Tiers ── */}
        <section
          id="macos"
          style={{
            maxWidth: 1160,
            margin: "0 auto",
            padding: "36px 24px 60px",
          }}
        >
          <div style={{ textAlign: "center", maxWidth: 740, margin: "0 auto 38px" }}>
            <div
              style={{
                fontSize: 11.5,
                fontWeight: 700,
                letterSpacing: "0.08em",
                textTransform: "uppercase",
                color: lg.blueText,
                marginBottom: 8,
              }}
            >
              <AppleOutlined /> SWIFT 6.4 · MACOS 27.3 LIQUID GLASS · APPLE SILICON
            </div>
            <h2 style={{ margin: "0 0 12px", fontSize: "clamp(26px, 3.2vw, 38px)", fontWeight: 800, letterSpacing: "-0.02em" }}>
              {isEn
                ? "Adapts from 16 GB MacBooks to 96+ GB AI Workstations"
                : "Адаптируется под любой Mac — от 16 до 96+ ГБ памяти"}
            </h2>
            <p style={{ margin: 0, fontSize: 15.5, color: lg.textSecondary }}>
              {isEn
                ? "Native translucent macOS client (~1.5 MB) pairs via markov://connect in one click and runs simulators and models locally on your Apple Silicon GPU."
                : "Лёгкий нативный клиент (~1,5 МБ) с настоящей за-оконной прозрачностью Liquid Glass подключается в один клик и запускает симуляторы и модели локально на вашем Mac."}
            </p>
          </div>

          <div className="ta-landing-tiers-grid">
            {macTiers.map((tier) => (
              <div
                key={tier.name}
                style={{
                  ...glassCardStyle,
                  background: tier.featured ? lg.indigoTint : lg.cardFill,
                  border: tier.featured
                    ? `1.5px solid ${lg.indigoFill}`
                    : `1px solid ${lg.cardBorder}`,
                  padding: 26,
                  display: "flex",
                  flexDirection: "column",
                  justifyContent: "space-between",
                  gap: 16,
                }}
              >
                <div>
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, marginBottom: 10 }}>
                    <span
                      style={{
                        fontSize: 11.5,
                        fontWeight: 700,
                        padding: "3px 10px",
                        borderRadius: 999,
                        background: tier.featured ? lg.indigoFill : lg.insetFieldFill,
                        color: tier.featured ? "#FFFFFF" : lg.textSecondary,
                      }}
                    >
                      {tier.ram}
                    </span>
                    <span style={{ fontSize: 11.5, color: lg.textTertiary, fontWeight: 600 }}>
                      {tier.footprint}
                    </span>
                  </div>
                  <h3 style={{ margin: "4px 0 8px", fontSize: 20, fontWeight: 700 }}>{tier.name}</h3>
                  <p style={{ margin: "0 0 16px", fontSize: 13.8, lineHeight: 1.5, color: lg.textSecondary }}>
                    {tier.desc}
                  </p>
                  <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                    {tier.bullets.map((b) => (
                      <div key={b} style={{ display: "flex", alignItems: "flex-start", gap: 8, fontSize: 13.3 }}>
                        <CheckCircleFilled style={{ color: lg.emerald, marginTop: 3, flexShrink: 0 }} />
                        <span>{b}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div style={{ textAlign: "center", marginTop: 30 }}>
            <a
              href={DOWNLOAD_MACOS_URL}
              style={{
                textDecoration: "none",
                background: lg.red,
                color: "#FFFFFF",
                border: "1px solid rgba(255,255,255,0.26)",
                boxShadow: "inset 0 1px 0 rgba(255,255,255,0.30), 0 10px 26px rgba(238, 52, 36, 0.32)",
                height: 46,
                padding: "0 28px",
                borderRadius: 999,
                fontSize: 14.5,
                fontWeight: 600,
                display: "inline-flex",
                alignItems: "center",
                gap: 9,
              }}
            >
              <DownloadOutlined />
              <span>
                {isEn
                  ? `Download MarkovAgent.app ${APP_VERSION_LABEL} (macOS arm64 · 1.5 MB)`
                  : `Скачать MarkovAgent.app ${APP_VERSION_LABEL} (macOS arm64 · 1,5 МБ)`}
              </span>
            </a>
          </div>
        </section>

        {/* ── Deployment Contours & Final Liquid Glass CTA ── */}
        <section
          id="deployment"
          style={{
            maxWidth: 1160,
            margin: "0 auto",
            padding: "24px 24px 80px",
          }}
        >
          <div className="ta-landing-deploy-grid">
            <div style={{ ...glassCardStyle, padding: 28 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 10 }}>
                <ApiOutlined style={{ fontSize: 20, color: lg.blueText }} />
                <h3 style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>
                  {isEn ? "Markov Cloud + Local Mac Nodes" : "Облако Markov Cloud + локальные узлы Mac"}
                </h3>
              </div>
              <p style={{ margin: 0, fontSize: 14.2, lineHeight: 1.55, color: lg.textSecondary }}>
                {isEn
                  ? "Open app.markovagent.app, pair your Mac in one click, and run tests immediately — scenarios and analytics live in the cloud while builds and Metal LLMs run locally."
                  : "Откройте app.markovagent.app, привяжите свой Mac в один клик и сразу запускайте прогоны: сценарии и отчёты доступны в облаке, а сборки и модели исполняются локально."}
              </p>
            </div>

            <div style={{ ...glassCardStyle, padding: 28 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 10 }}>
                <SafetyCertificateOutlined style={{ fontSize: 20, color: lg.emeraldText }} />
                <h3 style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>
                  {isEn ? "Air-Gapped On-Premise Enterprise Contour" : "Закрытый корпоративный контур (On-Premise)"}
                </h3>
              </div>
              <p style={{ margin: 0, fontSize: 14.2, lineHeight: 1.55, color: lg.textSecondary }}>
                {isEn
                  ? "Deploy the entire platform inside a bank or enterprise perimeter on your own hardware with local open-weight models, RBAC permissions, and zero external network calls."
                  : "Полное развёртывание на собственном оборудовании внутри защищённого периметра компании или банка: локальные веса моделей, строгий RBAC и нулевой внешний трафик."}
              </p>
            </div>
          </div>

          <div
            style={{
              marginTop: 36,
              padding: "38px 32px",
              borderRadius: 24,
              background: isDark
                ? "linear-gradient(135deg, rgba(99, 102, 241, 0.20) 0%, rgba(238, 52, 36, 0.16) 55%, rgba(16, 21, 35, 0.78) 100%)"
                : "linear-gradient(135deg, rgba(99, 102, 241, 0.12) 0%, rgba(238, 52, 36, 0.09) 55%, rgba(255, 255, 255, 0.85) 100%)",
              backdropFilter: "blur(28px) saturate(175%)",
              WebkitBackdropFilter: "blur(28px) saturate(175%)",
              border: `1px solid ${lg.windowBorder}`,
              boxShadow: lg.cardShadow,
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 24,
              flexWrap: "wrap",
            }}
          >
            <div style={{ maxWidth: 640 }}>
              <h3 style={{ margin: "0 0 8px", fontSize: 24, fontWeight: 800, letterSpacing: "-0.02em" }}>
                {isEn
                  ? "Start autonomous mobile testing in 60 seconds"
                  : "Запустите автономное тестирование за одну минуту"}
              </h3>
              <p style={{ margin: 0, fontSize: 14.8, color: lg.textSecondary }}>
                {isEn
                  ? "Sign in at app.markovagent.app, pair MarkovAgent.app via markov://connect, and hand any iOS or Android app to the agent."
                  : "Войдите в веб-приложение, подключите MarkovAgent.app одной кнопкой и передайте агенту любую сборку iOS или Android."}
              </p>
            </div>

            <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
              <button
                type="button"
                onClick={openConsole}
                style={{
                  appearance: "none",
                  border: "1px solid rgba(255,255,255,0.28)",
                  background: lg.red,
                  color: "#FFFFFF",
                  height: 44,
                  padding: "0 24px",
                  borderRadius: 999,
                  fontSize: 14,
                  fontWeight: 600,
                  cursor: "pointer",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 8,
                  boxShadow: "inset 0 1px 0 rgba(255,255,255,0.28), 0 8px 22px rgba(238, 52, 36, 0.32)",
                }}
              >
                <span>{primaryActionLabel}</span>
                <ArrowRightOutlined style={{ fontSize: 11 }} />
              </button>

              <a
                href={DOWNLOAD_MACOS_URL}
                style={{
                  textDecoration: "none",
                  color: lg.textPrimary,
                  background: lg.capsuleFill,
                  border: `1px solid ${lg.windowBorder}`,
                  height: 44,
                  padding: "0 20px",
                  borderRadius: 999,
                  fontSize: 14,
                  fontWeight: 600,
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 8,
                }}
              >
                <AppleOutlined />
                <span>{isEn ? "macOS Client" : "Клиент macOS"}</span>
              </a>
            </div>
          </div>
        </section>
      </main>

      {/* ── Translucent Liquid Glass Footer ── */}
      <footer
        style={{
          position: "relative",
          zIndex: 1,
          borderTop: `1px solid ${lg.hairline}`,
          background: isDark ? "rgba(10, 14, 24, 0.65)" : "rgba(255, 255, 255, 0.55)",
          backdropFilter: "blur(20px)",
          WebkitBackdropFilter: "blur(20px)",
          padding: "24px",
        }}
      >
        <div
          style={{
            maxWidth: 1160,
            margin: "0 auto",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 16,
            flexWrap: "wrap",
            fontSize: 13,
            color: lg.textSecondary,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <MarkovLogo size={24} logoUrl={branding.logoUrl} logoBackUrl={branding.logoBackUrl} />
            <span style={{ fontWeight: 700, color: lg.textPrimary }}>{brandName}</span>
            <span>·</span>
            <span>
              {isEn
                ? "Autonomous AI Mobile Testing Platform · Artel AI"
                : "Платформа автономного AI-тестирования · Artel AI"}
            </span>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 20, flexWrap: "wrap" }}>
            <a
              href={consoleHref}
              onClick={(e) => {
                if (!isExternalConsole) {
                  e.preventDefault();
                  navigate(consoleHref);
                }
              }}
              style={{ color: lg.textSecondary, textDecoration: "none" }}
            >
              {primaryActionLabel}
            </a>
            <a href={DOWNLOAD_MACOS_URL} style={{ color: lg.textSecondary, textDecoration: "none" }}>
              {isEn ? "Download for macOS" : "Скачать для macOS"}
            </a>
            <span>{APP_VERSION_LABEL} · 2026</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
