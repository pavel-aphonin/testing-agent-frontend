import {
  ApiOutlined,
  AppleOutlined,
  AppstoreAddOutlined,
  ArrowRightOutlined,
  BranchesOutlined,
  CheckCircleFilled,
  CloudServerOutlined,
  DeploymentUnitOutlined,
  DownloadOutlined,
  EyeOutlined,
  FileSearchOutlined,
  LockOutlined,
  RocketOutlined,
  SafetyCertificateOutlined,
  ThunderboltFilled,
} from "@ant-design/icons";
import { Button, Tag, Typography, theme } from "antd";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate } from "react-router-dom";

import { ThemeSwitcher } from "@/components/AppLayout";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { MarkovLogo } from "@/components/MarkovLogo";
import { BRAND_MARK_RED, DEFAULT_BRANDING, useBranding } from "@/hooks/useBranding";
import { useResolvedTheme } from "@/hooks/useResolvedTheme";
import { useAuthStore } from "@/store/auth";

const DOWNLOAD_MACOS_URL = "/downloads/MarkovAgent-macos-arm64.zip";

interface FeatureItem {
  icon: ReactNode;
  title: string;
  desc: string;
  badge: string;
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
  const { token } = theme.useToken();
  const resolvedTheme = useResolvedTheme();
  const isDark = resolvedTheme === "dark";
  const branding = useBranding();
  const authToken = useAuthStore((s) => s.token);
  const isAuthed = Boolean(authToken && authToken.trim());

  const isEn = (i18n.resolvedLanguage || i18n.language || "ru")
    .toLowerCase()
    .startsWith("en");

  const isDefaultBrand =
    !branding.productName ||
    branding.productName === DEFAULT_BRANDING.productName ||
    branding.productName === "Марков" ||
    branding.productName === "Markov";

  const brandName = isDefaultBrand ? (isEn ? "Markov" : "Марков") : branding.productName;

  const primaryActionPath = isAuthed ? "/dashboard" : "/login";
  const primaryActionLabel = isAuthed
    ? isEn
      ? "Open Console"
      : "Открыть панель"
    : isEn
    ? "Sign in to Cloud"
    : "Войти в облако";

  const metrics = isEn
    ? [
        { value: "≤ 1 sec", label: "Target step speed via PUCT + Go-Explore & speculative execution" },
        { value: "13 AI Roles", label: "One specialized agent per cognitive role in the pipeline" },
        { value: "16 → 96+ GB", label: "Scales from lightweight Core-Only Macs to Full AI workstations" },
        { value: "Cloud & On-Prem", label: "Identical operation in cloud SaaS or air-gapped bank networks" },
      ]
    : [
        { value: "≤ 1 сек", label: "Целевая скорость шага обхода (PUCT + Go-Explore и спекулятивный запуск)" },
        { value: "13 ролей ИИ", label: "Специализированный конвейер: одна когнитивная роль — один агент" },
        { value: "16 → 96+ ГБ", label: "Работает и на базовых Mac в режиме «Только ядро», и на AI-станциях" },
        { value: "Cloud и On-Prem", label: "Единая архитектура для облака и закрытого банковского контура" },
      ];

  const features: FeatureItem[] = isEn
    ? [
        {
          icon: <BranchesOutlined />,
          badge: "PUCT + Go-Explore",
          title: "Autonomous State-Graph Exploration",
          desc: "Builds a complete interactive map of screens and transitions without getting trapped in infinite product feeds, catalogs, or duplicate article cards.",
        },
        {
          icon: <DeploymentUnitOutlined />,
          badge: "Visual Scenarios",
          title: "Visual Flow Editor & Encrypted Vault",
          desc: "Compose pre-login, debug-menu, or payment scenarios visually and inject approved test credentials from the encrypted vault at launch.",
        },
        {
          icon: <EyeOutlined />,
          badge: "Live Video & Snapshots",
          title: "Real-Time Simulator Stream & Hot Snapshots",
          desc: "Watch live iOS Simulator and Android Emulator video through NAT right in the browser, and branch new runs instantly from any discovered screen.",
        },
        {
          icon: <FileSearchOutlined />,
          badge: "RAG Verification",
          title: "Knowledge Base & Spec Compliance",
          desc: "Upload product specs, PRDs, and regulations — the agent cross-checks live UI states against documentation and files structured defect reports.",
        },
        {
          icon: <AppstoreAddOutlined />,
          badge: "Enterprise Ready",
          title: "Configurable Dictionaries, Dashboards & RBAC",
          desc: "Customize defect statuses, priorities, permissions, analytics widgets, and workspace branding without touching code.",
        },
        {
          icon: <CloudServerOutlined />,
          badge: "High Concurrency",
          title: "Built for Thousands of Concurrent Runs",
          desc: "Stateless control plane pairs seamlessly with fleets of Apple Silicon runner nodes and isolated device pools.",
        },
      ]
    : [
        {
          icon: <BranchesOutlined />,
          badge: "PUCT + Go-Explore",
          title: "Умный обход и живой граф состояний",
          desc: "Автоматически строит карту экранов и переходов любого приложения, не застревая в бесконечных лентах, каталогах товаров и однотипных карточках.",
        },
        {
          icon: <DeploymentUnitOutlined />,
          badge: "Визуальные сценарии",
          title: "Графовый редактор и хранилище данных",
          desc: "Собирайте хитрые сценарии входа, дебаг-меню и платежей из готовых блоков и безопасно передавайте агенту тестовые учётные записи при старте.",
        },
        {
          icon: <EyeOutlined />,
          badge: "Видео в реальном времени",
          title: "Живая трансляция экрана и горячие слепки",
          desc: "Наблюдайте за работой iOS Simulator и Android Emulator в реальном времени сквозь NAT и запускайте проверки мгновенно с любого ранее открытого экрана.",
        },
        {
          icon: <FileSearchOutlined />,
          badge: "База знаний RAG",
          title: "Сверка интерфейса с ТЗ и документацией",
          desc: "Загружайте спецификации и регламенты — агент сопоставляет фактическое поведение экранов с требованиями и оформляет воспроизводимые дефекты.",
        },
        {
          icon: <AppstoreAddOutlined />,
          badge: "Гибкая настройка",
          title: "Единые справочники, дашборды и роли RBAC",
          desc: "Настраивайте приоритеты, статусы дефектов, права доступа, виджеты аналитики и фирменную палитру под стандарты вашей компании.",
        },
        {
          icon: <CloudServerOutlined />,
          badge: "Масштабируемость",
          title: "Готовность к корпоративным нагрузкам",
          desc: "Лёгкий управляющий контур объединяет десятки и сотни изолированных раннеров и ферм эмуляторов для тысяч параллельных прогонов.",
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
          ram: "16 GB RAM",
          name: "Core-Only Mode",
          footprint: "< 300 MB RAM · Zero LLMs loaded",
          desc: "Ideal for standard 16 GB MacBooks. Runs deterministic PUCT + Go-Explore state discovery at maximum speed without loading neural weights.",
          bullets: [
            "Fast structural & accessibility-tree exploration",
            "Live simulator mirror streaming to cloud",
            "16 GB unified-memory OOM protection built in",
          ],
        },
        {
          ram: "24 GB RAM",
          name: "Compact AI",
          footprint: "~6.5 GB Metal GPU · Multimodal",
          desc: "Balanced single-model AI tier powered by multimodal Gemma 4 E4B on Apple Silicon Metal GPU.",
          bullets: [
            "Hybrid & Full AI exploration modes unlocked",
            "Visual grounding & smart form filling",
            "Zero Docker or Redis required on macOS",
          ],
        },
        {
          ram: "36–96+ GB RAM",
          name: "Full AI · 13 Agents",
          footprint: "In-memory Zero-Redis bus · Metal GPU",
          desc: "Maximum autonomy for workstation Macs. Launches all 13 specialized role runners over an ultra-fast in-process memory bus.",
          bullets: [
            "All 13 specialized Western AI roles active",
            "RAG spec verification & automatic defect triage",
            "1-click pairing via markov://connect & macOS Keychain",
          ],
          featured: true,
        },
      ]
    : [
        {
          ram: "16 ГБ ОЗУ",
          name: "Только ядро",
          footprint: "< 300 МБ ОЗУ · без загрузки LLM",
          desc: "Доступный старт на любом базовом Mac с 16 ГБ памяти: скоростной алгоритмический обход графа экранов без нагрузки на видеопамять.",
          bullets: [
            "Быстрый обход дерева доступности и сценариев",
            "Живая трансляция экрана симулятора в облако",
            "Встроенная защита от перегрузки памяти 16 ГБ",
          ],
        },
        {
          ram: "24 ГБ ОЗУ",
          name: "Компактный ИИ",
          footprint: "~6,5 ГБ Metal GPU · мультимодальный",
          desc: "Сбалансированный ИИ-режим на базе мультимодальной модели Google Gemma 4 E4B с аппаратным ускорением Apple Metal.",
          bullets: [
            "Доступны режимы «Гибридный» и «Только AI»",
            "Визуальное распознавание элементов и форм",
            "Работает без Docker и без внешнего Redis",
          ],
        },
        {
          ram: "36–96+ ГБ ОЗУ",
          name: "Полный ИИ · 13 агентов",
          footprint: "Локальная шина в памяти · Metal GPU",
          desc: "Максимальная глубина анализа для рабочих станций Mac: все 13 специализированных агентов работают параллельно через быструю шину в ОЗУ.",
          bullets: [
            "Полный ансамбль из 13 ролей западных моделей",
            "RAG-сверка с документацией и умный триаж багов",
            "Подключение в 1 клик (markov://) со Связкой ключей",
          ],
          featured: true,
        },
      ];

  const surfaceBg = isDark ? "#18181B" : "#FFFFFF";
  const elevatedBg = isDark ? "#202025" : "#FAFAFB";
  const subtleBorder = isDark ? "rgba(255, 255, 255, 0.09)" : "rgba(0, 0, 0, 0.08)";
  const accentGlow = isDark
    ? "radial-gradient(64% 48% at 50% 0%, rgba(224, 48, 33, 0.20) 0%, rgba(224, 48, 33, 0.04) 52%, transparent 100%)"
    : "radial-gradient(64% 48% at 50% 0%, rgba(212, 36, 22, 0.12) 0%, rgba(212, 36, 22, 0.02) 55%, transparent 100%)";

  return (
    <div
      style={{
        minHeight: "100dvh",
        background: token.colorBgLayout,
        color: token.colorText,
        position: "relative",
        overflowX: "hidden",
      }}
    >
      {/* Top ambient brand glow */}
      <div
        aria-hidden="true"
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          right: 0,
          height: 620,
          background: accentGlow,
          pointerEvents: "none",
          zIndex: 0,
        }}
      />

      {/* Sticky Glass Header */}
      <header
        style={{
          position: "sticky",
          top: 0,
          zIndex: 50,
          backdropFilter: "blur(18px)",
          WebkitBackdropFilter: "blur(18px)",
          background: isDark ? "rgba(17, 17, 19, 0.78)" : "rgba(245, 245, 245, 0.82)",
          borderBottom: `1px solid ${subtleBorder}`,
        }}
      >
        <div
          style={{
            maxWidth: 1200,
            margin: "0 auto",
            padding: "12px 24px",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 16,
            flexWrap: "wrap",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 28 }}>
            <Link
              to="/"
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 10,
                textDecoration: "none",
                color: token.colorText,
              }}
            >
              <MarkovLogo size={34} logoUrl={branding.logoUrl} logoBackUrl={branding.logoBackUrl} />
              <span style={{ fontSize: 18, fontWeight: 700, letterSpacing: "-0.02em" }}>
                {brandName}
              </span>
              <span
                style={{
                  fontSize: 11,
                  fontWeight: 600,
                  padding: "2px 8px",
                  borderRadius: 999,
                  background: isDark ? "rgba(255,255,255,0.07)" : "rgba(0,0,0,0.06)",
                  color: token.colorTextSecondary,
                }}
              >
                v0.16.6
              </span>
            </Link>

            <nav
              className="ta-landing-nav"
              aria-label={isEn ? "Section navigation" : "Навигация по разделам"}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 22,
                fontSize: 13.5,
                fontWeight: 500,
              }}
            >
              <a href="#capabilities" className="ta-landing-nav-link" style={{ color: token.colorTextSecondary }}>
                {isEn ? "Capabilities" : "Возможности"}
              </a>
              <a href="#architecture" className="ta-landing-nav-link" style={{ color: token.colorTextSecondary }}>
                {isEn ? "13 AI Roles" : "13 ролей ИИ"}
              </a>
              <a href="#macos" className="ta-landing-nav-link" style={{ color: token.colorTextSecondary }}>
                {isEn ? "macOS App" : "Клиент macOS"}
              </a>
              <a href="#deployment" className="ta-landing-nav-link" style={{ color: token.colorTextSecondary }}>
                {isEn ? "Deployment" : "Развёртывание"}
              </a>
            </nav>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <div
              className="ta-login-toolbar"
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 2,
                padding: "3px 5px",
                borderRadius: 999,
                background: surfaceBg,
                border: `1px solid ${subtleBorder}`,
              }}
            >
              <LanguageSwitcher compact />
              <span
                aria-hidden="true"
                style={{
                  width: 1,
                  height: 14,
                  background: subtleBorder,
                  display: "inline-block",
                }}
              />
              <ThemeSwitcher compact />
            </div>

            <Button
              type="primary"
              onClick={() => navigate(primaryActionPath)}
              icon={<ArrowRightOutlined />}
              iconPosition="end"
              style={{ fontWeight: 600, borderRadius: 999, height: 36, paddingInline: 18 }}
            >
              {primaryActionLabel}
            </Button>
          </div>
        </div>
      </header>

      <main style={{ position: "relative", zIndex: 1 }}>
        {/* Hero Section */}
        <section
          style={{
            maxWidth: 1200,
            margin: "0 auto",
            padding: "68px 24px 48px",
            textAlign: "center",
          }}
        >
          <div
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 8,
              padding: "6px 14px",
              borderRadius: 999,
              background: isDark ? "rgba(224, 48, 33, 0.14)" : "rgba(212, 36, 22, 0.09)",
              border: `1px solid ${isDark ? "rgba(255, 107, 92, 0.28)" : "rgba(212, 36, 22, 0.22)"}`,
              color: isDark ? "#FF8A7E" : "#B81D11",
              fontSize: 12.5,
              fontWeight: 600,
              marginBottom: 24,
            }}
          >
            <ThunderboltFilled />
            <span>
              {isEn
                ? "Autonomous Mobile QA Platform · iOS & Android · Native macOS 27.3 Liquid Glass"
                : "Платформа автономного ИИ-тестирования iOS и Android · macOS 27.3 Liquid Glass"}
            </span>
          </div>

          <Typography.Title
            level={1}
            style={{
              maxWidth: 920,
              margin: "0 auto 20px",
              fontSize: "clamp(32px, 4.6vw, 56px)",
              lineHeight: 1.12,
              letterSpacing: "-0.03em",
              fontWeight: 800,
            }}
          >
            {isEn
              ? "The autonomous AI agent that tests any mobile app like a live QA engineer"
              : "Автономный ИИ-агент, который тестирует мобильные приложения как живой инженер"}
          </Typography.Title>

          <Typography.Paragraph
            style={{
              maxWidth: 740,
              margin: "0 auto 34px",
              fontSize: "clamp(16px, 1.5vw, 19px)",
              lineHeight: 1.55,
              color: token.colorTextSecondary,
            }}
          >
            {isEn
              ? "Markov discovers screen graphs, executes visual scenarios with vault credentials, streams real-time simulator video, and verifies behavior against your specs at up to 1 second per step — in the cloud or fully air-gapped on-premise."
              : "«Марков» сам строит граф экранов и переходов, проходит сложные сценарии с тестовыми данными, транслирует видео симулятора в реальном времени и сверяет приложение с документацией со скоростью до 1 секунды на шаг."}
          </Typography.Paragraph>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: 14,
              flexWrap: "wrap",
              marginBottom: 52,
            }}
          >
            <Button
              type="primary"
              size="large"
              icon={<RocketOutlined />}
              onClick={() => navigate(primaryActionPath)}
              style={{
                height: 48,
                paddingInline: 28,
                borderRadius: 12,
                fontWeight: 600,
                fontSize: 15,
              }}
            >
              {isAuthed
                ? isEn
                  ? "Open Cloud Workspace"
                  : "Перейти в рабочее пространство"
                : isEn
                ? "Launch Cloud Console"
                : "Открыть облачную консоль"}
            </Button>

            <Button
              size="large"
              href={DOWNLOAD_MACOS_URL}
              icon={<AppleOutlined />}
              style={{
                height: 48,
                paddingInline: 24,
                borderRadius: 12,
                fontWeight: 600,
                fontSize: 15,
                background: surfaceBg,
                borderColor: subtleBorder,
              }}
            >
              {isEn
                ? "Download MarkovAgent for macOS (arm64)"
                : "Скачать MarkovAgent для macOS (arm64)"}
            </Button>
          </div>

          {/* Interactive Architecture Showcase Preview Window */}
          <div
            style={{
              maxWidth: 1080,
              margin: "0 auto",
              borderRadius: 20,
              background: surfaceBg,
              border: `1px solid ${subtleBorder}`,
              boxShadow: isDark
                ? "0 28px 70px rgba(0, 0, 0, 0.55)"
                : "0 24px 60px rgba(15, 23, 42, 0.10)",
              overflow: "hidden",
              textAlign: "left",
            }}
          >
            {/* Window Top Chrome */}
            <div
              style={{
                padding: "12px 18px",
                borderBottom: `1px solid ${subtleBorder}`,
                background: elevatedBg,
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 12,
                flexWrap: "wrap",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <span style={{ width: 11, height: 11, borderRadius: "50%", background: "#FF5F57", display: "inline-block" }} />
                <span style={{ width: 11, height: 11, borderRadius: "50%", background: "#FEBC2E", display: "inline-block" }} />
                <span style={{ width: 11, height: 11, borderRadius: "50%", background: "#28C840", display: "inline-block" }} />
                <span
                  style={{
                    marginLeft: 10,
                    fontSize: 12.5,
                    fontWeight: 600,
                    color: token.colorTextSecondary,
                  }}
                >
                  {isEn
                    ? "Live Exploration · Full AI (13 Agents) · iPhone 17 Pro (iOS 27)"
                    : "Живой прогон · Полный ИИ (13 агентов) · iPhone 17 Pro (iOS 27)"}
                </span>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <span
                  style={{
                    fontSize: 12,
                    fontWeight: 600,
                    padding: "3px 10px",
                    borderRadius: 999,
                    background: "rgba(82, 196, 26, 0.14)",
                    color: isDark ? "#73D13D" : "#237804",
                  }}
                >
                  ● {isEn ? "0.86 sec / step" : "0,86 сек / шаг"}
                </span>
                <span
                  style={{
                    fontSize: 12,
                    fontWeight: 600,
                    padding: "3px 10px",
                    borderRadius: 999,
                    background: isDark ? "rgba(255,255,255,0.07)" : "rgba(0,0,0,0.06)",
                    color: token.colorTextSecondary,
                  }}
                >
                  {isEn ? "MarkovAgent · Apple M-Series Connected" : "MarkovAgent · Mac подключён"}
                </span>
              </div>
            </div>

            {/* 3-Column Live Telemetry & State Preview */}
            <div className="ta-landing-preview-grid">
              {/* Column 1: Discovered State Graph */}
              <div
                style={{
                  padding: 22,
                  borderRight: `1px solid ${subtleBorder}`,
                  display: "flex",
                  flexDirection: "column",
                  gap: 12,
                }}
              >
                <div style={{ fontSize: 12, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.05em", color: token.colorTextTertiary }}>
                  {isEn ? "Discovered Screen Graph" : "Граф найденных экранов"}
                </div>
                {(isEn
                  ? [
                      { step: "01", title: "Sign-In & Debug Auth", meta: "Vault credentials injected", done: true },
                      { step: "02", title: "Accounts Dashboard", meta: "14 interactive elements mapped", done: true },
                      { step: "03", title: "Internal Transfer · 1 000 ₽", meta: "Source balance > 0 verified", active: true },
                      { step: "04", title: "Confirmation & Receipt", meta: "RAG spec check passed", done: false },
                    ]
                  : [
                      { step: "01", title: "Авторизация стенда", meta: "Подставлены данные из хранилища", done: true },
                      { step: "02", title: "Главный экран и счета", meta: "Размечено 14 интерактивных узлов", done: true },
                      { step: "03", title: "Перевод между счетами · 1 000 ₽", meta: "Проверен положительный баланс списания", active: true },
                      { step: "04", title: "Подтверждение и чек операции", meta: "Сверка со спецификацией RAG", done: false },
                    ]
                ).map((node) => (
                  <div
                    key={node.step}
                    style={{
                      padding: "11px 14px",
                      borderRadius: 12,
                      background: node.active
                        ? isDark
                          ? "rgba(224, 48, 33, 0.14)"
                          : "rgba(212, 36, 22, 0.07)"
                        : elevatedBg,
                      border: `1px solid ${
                        node.active ? BRAND_MARK_RED : subtleBorder
                      }`,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: 10,
                    }}
                  >
                    <div>
                      <div style={{ fontSize: 13.5, fontWeight: 600 }}>{node.title}</div>
                      <div style={{ fontSize: 12, color: token.colorTextSecondary }}>{node.meta}</div>
                    </div>
                    <span
                      style={{
                        fontSize: 11.5,
                        fontWeight: 700,
                        color: node.active
                          ? isDark
                            ? "#FF8A7E"
                            : BRAND_MARK_RED
                          : node.done
                          ? "#52C41A"
                          : token.colorTextTertiary,
                      }}
                    >
                      {node.active ? (isEn ? "ACTIVE" : "ШАГ") : node.done ? "✓" : node.step}
                    </span>
                  </div>
                ))}
              </div>

              {/* Column 2: Active 13-Agent Bus Stream */}
              <div
                style={{
                  padding: 22,
                  display: "flex",
                  flexDirection: "column",
                  justifyContent: "space-between",
                  gap: 14,
                }}
              >
                <div>
                  <div style={{ fontSize: 12, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.05em", color: token.colorTextTertiary, marginBottom: 12 }}>
                    {isEn ? "In-Memory 13-Agent Decision Trace" : "Конвейер решений 13 ИИ-агентов"}
                  </div>
                  <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                    {(isEn
                      ? [
                          { role: "PLANNER", model: "Gemma 4 E4B", text: "Selected amount input & submit button on Transfer screen" },
                          { role: "GROUNDER", model: "OmniParser v2", text: "Verified tap coordinates (196, 612) · zero overlap" },
                          { role: "SAFETY", model: "Shieldstral 1.0", text: "Action approved · non-destructive sandbox environment" },
                          { role: "RAG VERIFIER", model: "Ministral 3 8B", text: "Matched transfer commission rule against PRD §4.2" },
                        ]
                      : [
                          { role: "ПЛАНИРОВЩИК", model: "Gemma 4 E4B", text: "Выбран ввод суммы 1 000 ₽ и кнопка подтверждения перевода" },
                          { role: "НАВИГАТОР", model: "OmniParser v2", text: "Координаты нажатия (196, 612) верифицированы без перекрытий" },
                          { role: "БЕЗОПАСНОСТЬ", model: "Shieldstral 1.0", text: "Действие разрешено политикой тестового контура" },
                          { role: "RAG-КОНТРОЛЬ", model: "Ministral 3 8B", text: "Экран соответствует разделу §4.2 спецификации переводов" },
                        ]
                    ).map((ev) => (
                      <div
                        key={ev.role}
                        style={{
                          padding: "10px 12px",
                          borderRadius: 10,
                          background: elevatedBg,
                          border: `1px solid ${subtleBorder}`,
                        }}
                      >
                        <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 3 }}>
                          <span style={{ fontSize: 11, fontWeight: 700, color: isDark ? "#FF8A7E" : BRAND_MARK_RED }}>
                            {ev.role}
                          </span>
                          <span style={{ fontSize: 11, color: token.colorTextTertiary }}>{ev.model}</span>
                        </div>
                        <div style={{ fontSize: 12.5, color: token.colorText }}>{ev.text}</div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* 4 Metric Cards */}
          <div className="ta-landing-metrics-grid" style={{ maxWidth: 1080, margin: "28px auto 0" }}>
            {metrics.map((m) => (
              <div
                key={m.value}
                style={{
                  padding: "20px 22px",
                  borderRadius: 16,
                  background: surfaceBg,
                  border: `1px solid ${subtleBorder}`,
                  textAlign: "left",
                }}
              >
                <div
                  style={{
                    fontSize: 28,
                    fontWeight: 800,
                    letterSpacing: "-0.02em",
                    color: isDark ? "#FF6B5C" : BRAND_MARK_RED,
                    marginBottom: 6,
                  }}
                >
                  {m.value}
                </div>
                <div style={{ fontSize: 13, lineHeight: 1.45, color: token.colorTextSecondary }}>
                  {m.label}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Capabilities Bento Grid */}
        <section
          id="capabilities"
          style={{
            maxWidth: 1200,
            margin: "0 auto",
            padding: "64px 24px",
          }}
        >
          <div style={{ textAlign: "center", maxWidth: 720, margin: "0 auto 44px" }}>
            <Typography.Title level={2} style={{ marginBottom: 12, fontSize: "clamp(26px, 3.2vw, 38px)", letterSpacing: "-0.02em" }}>
              {isEn
                ? "Everything needed for autonomous mobile QA"
                : "Полный цикл автономного тестирования мобильных приложений"}
            </Typography.Title>
            <Typography.Paragraph style={{ fontSize: 16, color: token.colorTextSecondary, margin: 0 }}>
              {isEn
                ? "Works identically on any app you hand it — from mobile banking SuperApps to media, messengers, and productivity suites."
                : "Одинаково уверенно обходит банковские супераппы, маркетплейсы, медиасервисы и любые пользовательские сборки `.app` и `.apk`."}
            </Typography.Paragraph>
          </div>

          <div className="ta-landing-bento-grid">
            {features.map((f) => (
              <div
                key={f.title}
                style={{
                  padding: 26,
                  borderRadius: 18,
                  background: surfaceBg,
                  border: `1px solid ${subtleBorder}`,
                  display: "flex",
                  flexDirection: "column",
                  gap: 12,
                }}
              >
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                  <span
                    style={{
                      width: 42,
                      height: 42,
                      borderRadius: 12,
                      display: "inline-flex",
                      alignItems: "center",
                      justifyContent: "center",
                      fontSize: 20,
                      background: isDark ? "rgba(224, 48, 33, 0.16)" : "rgba(212, 36, 22, 0.10)",
                      color: isDark ? "#FF6B5C" : BRAND_MARK_RED,
                    }}
                  >
                    {f.icon}
                  </span>
                  <span
                    style={{
                      fontSize: 11.5,
                      fontWeight: 600,
                      padding: "3px 10px",
                      borderRadius: 999,
                      background: elevatedBg,
                      border: `1px solid ${subtleBorder}`,
                      color: token.colorTextSecondary,
                    }}
                  >
                    {f.badge}
                  </span>
                </div>
                <Typography.Title level={4} style={{ margin: "4px 0 0", fontSize: 18 }}>
                  {f.title}
                </Typography.Title>
                <Typography.Paragraph style={{ margin: 0, fontSize: 14, lineHeight: 1.55, color: token.colorTextSecondary }}>
                  {f.desc}
                </Typography.Paragraph>
              </div>
            ))}
          </div>
        </section>

        {/* 13 AI Roles & Western Model Stack */}
        <section
          id="architecture"
          style={{
            maxWidth: 1200,
            margin: "0 auto",
            padding: "48px 24px 64px",
          }}
        >
          <div
            style={{
              padding: "40px 32px",
              borderRadius: 22,
              background: surfaceBg,
              border: `1px solid ${subtleBorder}`,
            }}
          >
            <div style={{ maxWidth: 780, marginBottom: 28 }}>
              <Tag
                color="red"
                style={{ borderRadius: 999, paddingInline: 12, fontWeight: 600, marginBottom: 12 }}
              >
                {isEn ? "1 Role = 1 Specialized Agent" : "Одна роль — один специализированный агент"}
              </Tag>
              <Typography.Title level={2} style={{ marginTop: 0, marginBottom: 12, fontSize: "clamp(24px, 3vw, 34px)" }}>
                {isEn
                  ? "13-Role Multi-Agent Architecture on a Verified Western Model Stack"
                  : "Ансамбль из 13 ИИ-агентов на проверенном стеке западных моделей"}
              </Typography.Title>
              <Typography.Paragraph style={{ fontSize: 15.5, color: token.colorTextSecondary, margin: 0 }}>
                {isEn
                  ? "Instead of one slow monolithic prompt, Markov splits perception, planning, coordinate grounding, safety guardrails, and spec verification across 13 specialized roles assignable in the UI."
                  : "Вместо одной медленной монолитной модели «Марков» разделяет восприятие экрана, планирование, расчёт координат, контроль безопасности и сверку с ТЗ между 13 независимыми ролями с гибким назначением моделей в интерфейсе."}
              </Typography.Paragraph>
            </div>

            <div style={{ display: "flex", flexWrap: "wrap", gap: 10, marginBottom: 28 }}>
              {aiRoles.map((role, idx) => (
                <span
                  key={role}
                  style={{
                    padding: "8px 14px",
                    borderRadius: 10,
                    background: elevatedBg,
                    border: `1px solid ${subtleBorder}`,
                    fontSize: 13,
                    fontWeight: 500,
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 8,
                  }}
                >
                  <span style={{ fontSize: 11, fontWeight: 700, color: isDark ? "#FF6B5C" : BRAND_MARK_RED }}>
                    {String(idx + 1).padStart(2, "0")}
                  </span>
                  <span>{role}</span>
                </span>
              ))}
            </div>

            <div
              style={{
                paddingTop: 20,
                borderTop: `1px solid ${subtleBorder}`,
                display: "flex",
                alignItems: "center",
                gap: 10,
                flexWrap: "wrap",
              }}
            >
              <span style={{ fontSize: 12.5, fontWeight: 700, color: token.colorTextSecondary, marginRight: 6 }}>
                {isEn ? "Supported local & on-prem stack:" : "Базовый стек моделей:"}
              </span>
              {westernModels.map((m) => (
                <span
                  key={m}
                  style={{
                    fontSize: 12,
                    fontWeight: 600,
                    padding: "4px 11px",
                    borderRadius: 999,
                    background: isDark ? "rgba(255,255,255,0.06)" : "rgba(0,0,0,0.05)",
                    color: token.colorTextSecondary,
                  }}
                >
                  {m}
                </span>
              ))}
            </div>
          </div>
        </section>

        {/* Native macOS 27.3 Liquid Glass Client Section */}
        <section
          id="macos"
          style={{
            maxWidth: 1200,
            margin: "0 auto",
            padding: "48px 24px 64px",
          }}
        >
          <div style={{ textAlign: "center", maxWidth: 760, margin: "0 auto 40px" }}>
            <div
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 8,
                fontSize: 12.5,
                fontWeight: 600,
                color: token.colorTextSecondary,
                marginBottom: 10,
              }}
            >
              <AppleOutlined />
              <span>Swift 6.4 · macOS 27.3 Liquid Glass · Apple Silicon</span>
            </div>
            <Typography.Title level={2} style={{ marginTop: 0, marginBottom: 12, fontSize: "clamp(26px, 3.2vw, 38px)" }}>
              {isEn
                ? "Native MarkovAgent.app for Apple Silicon Macs"
                : "Нативный клиент MarkovAgent.app для macOS"}
            </Typography.Title>
            <Typography.Paragraph style={{ fontSize: 16, color: token.colorTextSecondary, margin: 0 }}>
              {isEn
                ? "Lightweight native Swift client (~1.5 MB) built to Apple HIG Liquid Glass standards. Pairs with your cloud or enterprise server in one click and adapts to your Mac's unified memory."
                : "Лёгкое нативное приложение на Swift (~1,5 МБ), собранное по стандартам Apple HIG Liquid Glass: подключается к облаку в один клик по ссылке markov:// и подстраивается под объём памяти вашего Mac."}
            </Typography.Paragraph>
          </div>

          <div className="ta-landing-tiers-grid">
            {macTiers.map((tier) => (
              <div
                key={tier.name}
                style={{
                  padding: 28,
                  borderRadius: 20,
                  background: surfaceBg,
                  border: tier.featured
                    ? `2px solid ${BRAND_MARK_RED}`
                    : `1px solid ${subtleBorder}`,
                  display: "flex",
                  flexDirection: "column",
                  justifyContent: "space-between",
                  gap: 18,
                  position: "relative",
                }}
              >
                <div>
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 10 }}>
                    <span
                      style={{
                        fontSize: 12,
                        fontWeight: 700,
                        padding: "3px 10px",
                        borderRadius: 999,
                        background: tier.featured
                          ? isDark
                            ? "rgba(224, 48, 33, 0.2)"
                            : "rgba(212, 36, 22, 0.1)"
                          : elevatedBg,
                        color: tier.featured ? (isDark ? "#FF8A7E" : BRAND_MARK_RED) : token.colorTextSecondary,
                      }}
                    >
                      {tier.ram}
                    </span>
                    <span style={{ fontSize: 12, color: token.colorTextTertiary }}>{tier.footprint}</span>
                  </div>
                  <Typography.Title level={4} style={{ margin: "4px 0 8px", fontSize: 20 }}>
                    {tier.name}
                  </Typography.Title>
                  <Typography.Paragraph style={{ fontSize: 14, color: token.colorTextSecondary, marginBottom: 16 }}>
                    {tier.desc}
                  </Typography.Paragraph>
                  <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                    {tier.bullets.map((b) => (
                      <div key={b} style={{ display: "flex", alignItems: "flex-start", gap: 8, fontSize: 13.5 }}>
                        <CheckCircleFilled style={{ color: "#52C41A", marginTop: 4, flexShrink: 0 }} />
                        <span>{b}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div style={{ textAlign: "center", marginTop: 32 }}>
            <Button
              type="primary"
              size="large"
              href={DOWNLOAD_MACOS_URL}
              icon={<DownloadOutlined />}
              style={{ height: 46, paddingInline: 28, borderRadius: 12, fontWeight: 600 }}
            >
              {isEn
                ? "Download MarkovAgent.app v0.16.6 (macOS arm64 · 1.5 MB)"
                : "Скачать MarkovAgent.app v0.16.6 (macOS arm64 · 1,5 МБ)"}
            </Button>
          </div>
        </section>

        {/* Cloud vs Air-Gapped Enterprise Deployment */}
        <section
          id="deployment"
          style={{
            maxWidth: 1200,
            margin: "0 auto",
            padding: "32px 24px 80px",
          }}
        >
          <div className="ta-landing-deploy-grid">
            <div
              style={{
                padding: 30,
                borderRadius: 20,
                background: surfaceBg,
                border: `1px solid ${subtleBorder}`,
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 12 }}>
                <ApiOutlined style={{ fontSize: 22, color: isDark ? "#FF6B5C" : BRAND_MARK_RED }} />
                <Typography.Title level={4} style={{ margin: 0 }}>
                  {isEn ? "Cloud Control Plane + Local Mac Runner" : "Облачная консоль + локальный Mac"}
                </Typography.Title>
              </div>
              <Typography.Paragraph style={{ color: token.colorTextSecondary, fontSize: 14.5, marginBottom: 0 }}>
                {isEn
                  ? "Start in 60 seconds with zero server setup. Manage scenarios, dashboards, and defect triage in the web cloud while simulators and local Metal GPU models run safely on your own Mac."
                  : "Старт за одну минуту без настройки серверов: управляйте сценариями, отчётами и триажем дефектов в веб-облаке, пока симуляторы и локальные модели крутятся на вашем Mac."}
              </Typography.Paragraph>
            </div>

            <div
              style={{
                padding: 30,
                borderRadius: 20,
                background: surfaceBg,
                border: `1px solid ${subtleBorder}`,
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 12 }}>
                <SafetyCertificateOutlined style={{ fontSize: 22, color: isDark ? "#FF6B5C" : BRAND_MARK_RED }} />
                <Typography.Title level={4} style={{ margin: 0 }}>
                  {isEn ? "Air-Gapped On-Premise Bank Contour" : "Закрытый банковский контур (On-Premise)"}
                </Typography.Title>
              </div>
              <Typography.Paragraph style={{ color: token.colorTextSecondary, fontSize: 14.5, marginBottom: 0 }}>
                {isEn
                  ? "Deploy the full stack inside your corporate perimeter on bare-metal servers with local open-weight LLMs, RBAC audit logs, SSO-ready JWT auth, and zero external internet traffic."
                  : "Полное развёртывание на собственном железе внутри защищённого периметра: локальные веса моделей, ролевая модель доступа RBAC, аудит действий и нулевой трафик во внешнюю сеть."}
              </Typography.Paragraph>
            </div>
          </div>

          {/* Bottom CTA Banner */}
          <div
            style={{
              marginTop: 40,
              padding: "44px 32px",
              borderRadius: 22,
              background: isDark
                ? "linear-gradient(135deg, rgba(224, 48, 33, 0.22) 0%, rgba(24, 24, 27, 0.96) 65%)"
                : "linear-gradient(135deg, rgba(212, 36, 22, 0.10) 0%, #FFFFFF 70%)",
              border: `1px solid ${isDark ? "rgba(255, 107, 92, 0.28)" : "rgba(212, 36, 22, 0.22)"}`,
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 24,
              flexWrap: "wrap",
            }}
          >
            <div style={{ maxWidth: 640 }}>
              <Typography.Title level={3} style={{ margin: "0 0 8px" }}>
                {isEn
                  ? "Ready to run autonomous exploration on your build?"
                  : "Готовы запустить автономную проверку вашего приложения?"}
              </Typography.Title>
              <Typography.Paragraph style={{ margin: 0, color: token.colorTextSecondary, fontSize: 15 }}>
                {isEn
                  ? "Sign in to the cloud workspace, connect your Mac in one click, and upload an iOS .app.zip or Android .apk."
                  : "Войдите в облачное пространство, подключите свой Mac в один клик и передайте агенту сборку iOS или Android."}
              </Typography.Paragraph>
            </div>
            <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
              <Button
                type="primary"
                size="large"
                icon={<LockOutlined />}
                onClick={() => navigate(primaryActionPath)}
                style={{ height: 46, paddingInline: 24, borderRadius: 12, fontWeight: 600 }}
              >
                {primaryActionLabel}
              </Button>
              <Button
                size="large"
                href={DOWNLOAD_MACOS_URL}
                icon={<AppleOutlined />}
                style={{ height: 46, paddingInline: 20, borderRadius: 12, fontWeight: 600 }}
              >
                {isEn ? "macOS Client" : "Клиент macOS"}
              </Button>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer
        style={{
          borderTop: `1px solid ${subtleBorder}`,
          padding: "28px 24px",
          background: surfaceBg,
        }}
      >
        <div
          style={{
            maxWidth: 1200,
            margin: "0 auto",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 16,
            flexWrap: "wrap",
            fontSize: 13,
            color: token.colorTextSecondary,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <MarkovLogo size={24} logoUrl={branding.logoUrl} logoBackUrl={branding.logoBackUrl} />
            <span style={{ fontWeight: 600, color: token.colorText }}>{brandName}</span>
            <span>·</span>
            <span>
              {isEn
                ? "Autonomous AI Mobile Testing Platform · Artel AI"
                : "Платформа автономного ИИ-тестирования · Artel AI"}
            </span>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 20, flexWrap: "wrap" }}>
            <Link to={primaryActionPath} style={{ color: token.colorTextSecondary }}>
              {primaryActionLabel}
            </Link>
            <a href={DOWNLOAD_MACOS_URL} style={{ color: token.colorTextSecondary }}>
              {isEn ? "Download for macOS" : "Скачать для macOS"}
            </a>
            <span>v0.16.6 · 2026</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
