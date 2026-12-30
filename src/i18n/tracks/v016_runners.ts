export const v016RunnersTranslations = {
  ru: {
    nav: {
      runners: "Подключённые устройства",
    },
    commandPalette: {
      actions: {
        connectMac: "Подключить Mac",
        connectMacSub: "Подключить локальный Mac через Марков Агент в один клик",
      },
    },
    workerStatus: {
      labels: {
        connected: "Подключено",
        stale: "Связь потеряна",
        unknown: "Не подключено",
      },
      hints: {
        connected:
          "Агент-исполнитель активен — можно запускать исследования. Нажмите, чтобы открыть узлы Mac.",
        stale:
          "Агент-исполнитель не отправлял сигнал дольше 15 секунд. Возможно, выполняется тяжёлый шаг.",
        unknown:
          "Агент-исполнитель не подключён. Проверьте запуск службы исполнителя.",
      },
      macNodesOnlineCount: "Узлов Mac: {{count}}",
      macNodesOnlineHint:
        "Активные узлы Mac: {{nodes}}. Нажмите для управления узлами.",
      connectMacCta: "Подключить Mac",
      connectMacHint:
        "Нет подключённых узлов Mac или исполнителей. Нажмите, чтобы подключить локальный Mac.",
    },
    newRunModal: {
      modes: {
        deterministic: "Только код",
        llm_only: "Только ИИ",
      },
      coreOnlyNodeHint:
        "Подключённый Mac работает в лёгком режиме «Только ядро» (для 16 ГБ памяти). Выберите режим «Только код» или включите пакет ИИ в приложении Марков Агент на Mac.",
      switchToCodeOnlyBtn: "Выбрать «Только код»",
    },
    runners: {
      title: "Подключённые компьютеры",
      subtitle: "Подключайте Mac команды для локальной работы с симуляторами и эмуляторами.",
      headerOnlineCount: "В сети: {{online}} из {{total}}",
      connectBtn: "Подключить Mac",
      searchPlaceholder: "Поиск по названию, чипу или имени хоста…",
      justNow: "только что",
      neverConnected: "Ещё не подключался",
      awaitingFirstConnect:
        "Характеристики появятся после первого подключения приложения Марков Агент",
      devicesSummary: "iOS: {{ios}} · Android: {{android}}",
      deletedToast: "Ключ отозван, Mac отключён",
      enabledToast: "Узел Mac включён",
      disabledToast: "Узел Mac отключён",
      renamedToast: "Название компьютера обновлено",
      tiers: {
        coreOnlyShort: "Только ядро · 16 ГБ",
        coreOnlyBadge: "Только ядро (16+ ГБ)",
        compactAiBadge: "Компактный AI",
        fullAiBadge: "Только AI · 13 ролей",
        coreOnlyTooltip:
          "Лёгкий режим от 16 ГБ ОЗУ: выполнение сценариев и быстрый алгоритмический обход без загрузки локальных моделей ИИ",
        compactAiTooltip:
          "Локальный компактный пакет моделей ИИ для Mac с 16–24 ГБ объединённой памяти",
        fullAiTooltip:
          "Режим «Только AI» с полным локальным конвейером из 13 ролей для Mac от 36 ГБ объединённой памяти",
      },
      status: {
        online: "В сети",
        busy: "Выполняет запуск",
        openCurrentRun: "Открыть ход текущего запуска",
        offline: "Не в сети",
        disabled: "Отключён",
      },
      columns: {
        node: "Компьютер",
        specs: "Характеристики Mac",
        tier: "Режим возможностей",
        devices: "Устройства",
        lastHeartbeat: "Последний сигнал",
      },
      actions: {
        enableHint: "Включить приём запусков на этом Mac",
        disableHint: "Временно отключить узел",
        enableAria: "Включить узел {{name}}",
        disableAria: "Отключить узел {{name}}",
        rename: "Переименовать",
        renameAria: "Переименовать узел {{name}}",
        ownerOnly: "Только владелец",
        waitForRun: "Отозвать ключ можно после завершения текущего запуска",
        revoke: "Отозвать ключ",
        revokeAria: "Отозвать ключ подключения {{name}}",
        revokeBtn: "Отозвать",
        deleteConfirmTitle: "Отозвать ключ?",
        deleteConfirmDesc:
          "{{name}} потеряет доступ к новым заданиям и исчезнет из списка. Для повторного подключения понадобится новый ключ.",
      },
      archBanner: {
        heading: "Двухуровневая архитектура для Mac с Apple Silicon",
        coreTitle: "Лёгкий режим «Только ядро» (для Mac от 16 ГБ ОЗУ)",
        coreDesc:
          "0 ГБ скачиваний, мгновенный старт, выполнение сценариев и быстрый алгоритмический обход.",
        corePillRam: "От 16 ГБ ОЗУ",
        corePillZeroDownload: "0 ГБ скачиваний · Мгновенный старт",
        aiTitle:
          "Режимы с локальным ИИ: «Компактный AI» (16–24 ГБ) и «Только AI · 13 ролей» (от 36 ГБ ОЗУ)",
        aiDesc:
          "Дозагрузка пакета моделей прямо внутри приложения «Марков Агент» для macOS.",
        aiPillCompact: "Компактный AI · 16–24 ГБ",
        aiPillFull: "Только AI · 13 ролей · 36+ ГБ",
      },
      empty: {
        title: "Пока не подключено ни одного Mac",
        description:
          "Создайте ключ подключения и откройте его в приложении «Марков Агент» для macOS в один клик — iOS-симуляторы и Android-эмуляторы определятся автоматически.",
      },
      connectModal: {
        step1Title: "Подключить Mac",
        step2Title: "Ключ подключения создан",
        step1Intro:
          "Укажите понятное название компьютера. После создания ключа вы сможете подключить приложение «Марков Агент» одной кнопкой.",
        defaultNodeName: "Мой MacBook Pro",
        nodeNameLabel: "Имя компьютера",
        safetyHint: "Ключ показывается один раз. Не отправляйте его в чат или по почте.",
        nodeNameRequired: "Введите имя компьютера",
        nodeNameHint:
          "Например: Рабочий MacBook Pro или Mac Studio QA-стенд. Режим памяти определится автоматически.",
        createKeyBtn: "Создать ключ",
        doneBtn: "Готово",
        createdToast: "Ключ подключения для Mac создан",
        createError: "Не удалось создать ключ подключения",
        oneClickHeading: "Быстрое подключение в один клик",
        oneClickDesc:
          "Если приложение «Марков Агент» уже установлено на этом Mac, нажмите кнопку ниже — адрес сервера и ключ передадутся автоматически.",
        openInMacAppBtn: "Открыть в Марков Агент для Mac",
        copyPairingLinkBtn: "Скопировать ссылку markov://",
        downloadSubtitle: "macOS 27.3 · Liquid Glass · Apple Silicon",
        downloadBtn: "Скачать для Mac",
        oneTimeSecretTitle:
          "Сохраните ключ — он показывается только один раз",
        oneTimeSecretDesc:
          "Для ручного подключения на другом Mac скопируйте адрес сервера и секретный ключ узла ниже.",
        serverUrlLabel: "Адрес сервера",
        nodeKeyLabel: "Ключ узла",
        copyBtn: "Копировать",
        copiedBtn: "Скопировано",
        copyServerAria: "Скопировать адрес сервера",
        copyKeyAria: "Скопировать ключ узла",
        copiedToast: "Скопировано в буфер обмена",
        copyError: "Не удалось скопировать в буфер обмена",
      },
      renameModal: {
        title: "Сведения о компьютере",
      },
    },
  },
  en: {
    nav: {
      runners: "Connected devices",
    },
    commandPalette: {
      actions: {
        connectMac: "Connect Mac Node",
        connectMacSub: "Pair a local Mac with Markov Agent in one click",
      },
    },
    workerStatus: {
      labels: {
        connected: "Connected",
        stale: "Stale signal",
        unknown: "Disconnected",
      },
      hints: {
        connected:
          "Explorer worker is active and ready to execute runs. Click to open Mac nodes.",
        stale:
          "Explorer worker has not sent a heartbeat for over 15 seconds. A heavy step may be in progress.",
        unknown:
          "Explorer worker is not connected. Verify that the worker service is running.",
      },
      macNodesOnlineCount: "Mac nodes: {{count}}",
      macNodesOnlineHint:
        "Active Mac nodes: {{nodes}}. Click to manage Mac nodes.",
      connectMacCta: "Connect Mac",
      connectMacHint:
        "No Mac nodes or workers connected. Click to pair your local Mac.",
    },
    newRunModal: {
      modes: {
        deterministic: "Code Only",
        llm_only: "AI Only",
      },
      coreOnlyNodeHint:
        'Your connected Mac is running in the lightweight "Core Only" mode (for 16 GB RAM). Select the "Code Only" mode or enable an AI model pack in the Markov Agent app on Mac.',
      switchToCodeOnlyBtn: 'Select "Code Only"',
    },
    runners: {
      title: "Connected computers",
      subtitle: "Connect your team’s Macs to work with simulators and emulators locally.",
      headerOnlineCount: "Online: {{online}} of {{total}}",
      connectBtn: "Connect Mac",
      searchPlaceholder: "Search by name, chip, or hostname…",
      justNow: "just now",
      neverConnected: "Never connected",
      awaitingFirstConnect:
        "Hardware specs will appear after the first connection from Markov Agent",
      devicesSummary: "iOS: {{ios}} · Android: {{android}}",
      deletedToast: "Key revoked and Mac disconnected",
      enabledToast: "Mac node enabled",
      disabledToast: "Mac node disabled",
      renamedToast: "Computer renamed",
      tiers: {
        coreOnlyShort: "Core Only · 16 GB",
        coreOnlyBadge: "Core Only (16+ GB)",
        compactAiBadge: "Compact AI",
        fullAiBadge: "AI Only · 13 Roles",
        coreOnlyTooltip:
          "Lightweight tier for 16+ GB RAM: scenario execution and fast algorithmic traversal with 0 GB model downloads",
        compactAiTooltip:
          "Local compact AI model pack for Macs with 16–24 GB unified memory",
        fullAiTooltip:
          "AI Only mode with the complete 13-role local pipeline for Macs with 36+ GB unified memory",
      },
      status: {
        online: "Online",
        busy: "Running test",
        openCurrentRun: "Open active run progress",
        offline: "Offline",
        disabled: "Disabled",
      },
      columns: {
        node: "Computer",
        specs: "Mac Specs",
        tier: "Capability Tier",
        devices: "Devices",
        lastHeartbeat: "Last Heartbeat",
      },
      actions: {
        enableHint: "Enable runs on this Mac",
        disableHint: "Temporarily disable node",
        enableAria: "Enable node {{name}}",
        disableAria: "Disable node {{name}}",
        rename: "Rename",
        renameAria: "Rename node {{name}}",
        ownerOnly: "Owner only",
        waitForRun: "Wait for the current run to finish before revoking the key",
        revoke: "Revoke key",
        revokeAria: "Revoke connection key for {{name}}",
        revokeBtn: "Revoke",
        deleteConfirmTitle: "Revoke key?",
        deleteConfirmDesc:
          "{{name}} will stop receiving new tasks and disappear from the list. You’ll need a new key to reconnect.",
      },
      archBanner: {
        heading: "Two-Tier Architecture for Apple Silicon Macs",
        coreTitle: 'Lightweight "Core Only" Mode (for Macs with 16+ GB RAM)',
        coreDesc:
          "0 GB downloads, instant start, scenario execution, and fast algorithmic traversal.",
        corePillRam: "16+ GB RAM",
        corePillZeroDownload: "0 GB Downloads · Instant Start",
        aiTitle:
          'Local AI Modes: "Compact AI" (16–24 GB) & "AI Only · 13 Roles" (36+ GB RAM)',
        aiDesc:
          "Download the AI model pack directly inside the Markov Agent app for macOS.",
        aiPillCompact: "Compact AI · 16–24 GB",
        aiPillFull: "AI Only · 13 Roles · 36+ GB",
      },
      empty: {
        title: "No Mac nodes connected yet",
        description:
          "Create a connection key and open it in the Markov Agent macOS app in one click — iOS Simulators and Android Emulators are discovered automatically.",
      },
      connectModal: {
        step1Title: "Connect Mac",
        step2Title: "Connection Key Created",
        step1Intro:
          "Give your Mac a recognizable name. Once the key is created, you can pair the Markov Agent app with a single click.",
        defaultNodeName: "My MacBook Pro",
        nodeNameLabel: "Computer name",
        safetyHint: "This key is shown only once. Do not share it in chat or by email.",
        nodeNameRequired: "Enter a computer name",
        nodeNameHint:
          "For example: Work MacBook Pro or QA Lab Mac Studio. Hardware capability tier is detected automatically.",
        createKeyBtn: "Create key",
        doneBtn: "Done",
        createdToast: "Mac connection key created",
        createError: "Failed to create connection key",
        oneClickHeading: "One-Click Pairing",
        oneClickDesc:
          "If Markov Agent is already installed on this Mac, click below — the server address and node key will be configured automatically.",
        openInMacAppBtn: "Open in Markov Agent for Mac",
        copyPairingLinkBtn: "Copy markov:// link",
        downloadSubtitle: "macOS 27.3 · Liquid Glass · Apple Silicon",
        downloadBtn: "Download for Mac",
        oneTimeSecretTitle: "Save this key — it is shown only once",
        oneTimeSecretDesc:
          "For manual setup on another Mac, copy the server address and secret node key below.",
        serverUrlLabel: "Server Address",
        nodeKeyLabel: "Node Key",
        copyBtn: "Copy",
        copiedBtn: "Copied",
        copyServerAria: "Copy server address",
        copyKeyAria: "Copy node key",
        copiedToast: "Copied to clipboard",
        copyError: "Failed to copy to clipboard",
      },
      renameModal: {
        title: "Computer details",
      },
    },
  },
} as const;
