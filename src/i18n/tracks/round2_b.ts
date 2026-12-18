export const round2BTranslations = {
  ru: {
    notify: {
      success: "Успешно",
      error: "Ошибка",
      warning: "Внимание",
      info: "Информация",
    },
    themeTokens: {
      rows: {
        colorBgElevated: {
          title: "Модальные окна и панели",
          desc: "Диалоги, боковые панели и всплывающие контейнеры",
        },
        colorBgSpotlight: {
          title: "Поповеры и меню",
          desc: "Всплывающие подсказки, поповеры и контекстные меню",
        },
      },
    },
    profile: {
      interfaceLanguage: "Язык интерфейса",
      languageSaved: "Язык интерфейса обновлён",
      languages: {
        ru: "Русский",
        en: "English",
      },
    },
    settings: {
      cPuct: "Коэффициент ширины поиска",
      cPuctHelp:
        "Баланс между охватом новых экранов и глубиной проверки текущего пути (рекомендуется 1.0–2.0).",
      cPuctTooltip:
        "Технический параметр дерева поиска PUCT (c_puct). Значения выше 1.5 побуждают агента исследовать больше альтернативных ветвей, ниже 1.0 — глубже проходить выбранный сценарий.",
    },
    appDetail: {
      reviewsCount_one: "{{count}} отзыв",
      reviewsCount_few: "{{count}} отзыва",
      reviewsCount_many: "{{count}} отзывов",
      reviewsCount_other: "{{count}} отзывов",
      installsCount_one: "{{count}} установка",
      installsCount_few: "{{count}} установки",
      installsCount_many: "{{count}} установок",
      installsCount_other: "{{count}} установок",
    },
    adminDevices: {
      searchPlaceholder: "Поиск по устройству, платформе или ОС…",
      noSearchResults: "Устройства по запросу не найдены",
    },
    workspaceMembers: {
      searchPlaceholder: "Поиск по email или роли…",
      noSearchResults: "Участники по запросу не найдены",
      selectWorkspaceDesc:
        "Выберите рабочее пространство в верхнем меню, чтобы просматривать участников и управлять доступом.",
    },
  },
  en: {
    notify: {
      success: "Success",
      error: "Error",
      warning: "Warning",
      info: "Information",
    },
    themeTokens: {
      rows: {
        colorBgElevated: {
          title: "Modals & drawers",
          desc: "Dialogs, drawers, and elevated overlay surfaces",
        },
        colorBgSpotlight: {
          title: "Popovers & menus",
          desc: "Tooltips, popovers, and floating context menus",
        },
      },
    },
    profile: {
      interfaceLanguage: "Interface language",
      languageSaved: "Interface language updated",
      languages: {
        ru: "Русский",
        en: "English",
      },
    },
    settings: {
      cPuct: "Exploration breadth factor",
      cPuctHelp:
        "Balances discovering new screens vs. testing deeper along promising flows (recommended 1.0–2.0).",
      cPuctTooltip:
        "Technical PUCT tree-search constant (c_puct). Higher values (> 1.5) explore more alternative UI branches; lower values (< 1.0) exploit the current path more deeply.",
    },
    appDetail: {
      reviewsCount_one: "{{count}} review",
      reviewsCount_other: "{{count}} reviews",
      installsCount_one: "{{count}} install",
      installsCount_other: "{{count}} installs",
    },
    adminDevices: {
      searchPlaceholder: "Search by device, platform, or OS…",
      noSearchResults: "No devices match your search",
    },
    workspaceMembers: {
      searchPlaceholder: "Search by email or role…",
      noSearchResults: "No matching members found",
      selectWorkspaceDesc:
        "Select a workspace in the top bar to view members and manage access.",
    },
  },
} as const;
