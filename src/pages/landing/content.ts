export const content = {
  "ru": {
    "name": "Марков",
    "nav": [
      "Пример отчёта",
      "Как работает",
      "Развёртывание",
      "Для Mac"
    ],
    "compact": [
      "Отчёт",
      "Как работает",
      "Данные",
      "Для Mac"
    ],
    "login": "Войти",
    "platform": "ИИ-тестирование для iOS и Android",
    "headline": [
      "Найдите ошибку",
      "раньше клиента."
    ],
    "lead": [
      "Перевод должен быть бесплатным.",
      "Посмотрите, как Марков находит лишние 50 ₽ до подтверждения."
    ],
    "demo": "Пример отчёта",
    "request": "Запросить доступ",
    "hint": "Пример откроется без регистрации.",
    "shortHint": "Пример без регистрации",
    "report": "Откуда взялись 50 ₽?",
    "transfer": "Перевод между счетами",
    "trace": [
      "Войти в приложение",
      "Выбрать два счёта",
      "Ввести 1 000 ₽",
      "Проверить комиссию"
    ],
    "finding": "Лишние 50 ₽ при переводе",
    "facts": [
      [
        "Требование",
        "Между своими счетами — без комиссии."
      ],
      [
        "На экране",
        "Комиссия 50 ₽. К списанию 1 050 ₽."
      ]
    ],
    "details": "Как повторить ошибку",
    "how": "Как это работает",
    "process": "От сборки до отчёта",
    "steps": [
      {
        "title": "Добавьте сборку",
        "body": "Загрузите ZIP со сборкой .app для симулятора iOS или APK для эмулятора Android.",
        "label": "Сборка для iOS",
        "value": "Transfer.app.zip"
      },
      {
        "title": "Опишите сценарий",
        "body": "Укажите шаги и ожидаемый результат. Для сверки с требованиями прикрепите документ.",
        "label": "Ожидаемая комиссия",
        "value": "0 ₽"
      },
      {
        "title": "Разберите результат",
        "body": "Откройте карту экранов и покажите разработчику, на каком шаге возникла ошибка.",
        "label": "Комиссия на экране",
        "value": "50 ₽"
      }
    ],
    "infra": "Где хранятся данные?",
    "cloud": "В облаке",
    "cloudText": "Сборки, сценарии и отчёты хранятся в облаке. Агент скачивает сборку на ваш Mac и запускает тест.",
    "requirements": "Требования к Mac",
    "local": "В вашей сети",
    "localText": "Разместите сервер и узлы в своей сети. Вы решаете, кто получит доступ к сборкам, сценариям и отчётам.",
    "mac": "Приложение для Mac",
    "which": "Какой Mac нужен?",
    "macBody": "Нужен Mac с Apple Silicon и macOS 26 или новее. Выберите режим по объёму памяти Mac. Модели скачиваются отдельно.",
    "modes": [
      [
        "От 16 ГБ",
        "Только ядро",
        "Обход без языковой модели"
      ],
      [
        "От 16 ГБ",
        "Компактный AI",
        "Gemma 4 E4B · рекомендуем 18 ГБ"
      ],
      [
        "От 36 ГБ",
        "Только AI · 13 ролей",
        "11 ролей с LLM и 2 алгоритмические"
      ]
    ],
    "download": "Скачать агент для Mac",
    "setup": "Что установить",
    "next": "Теперь ваша сборка.",
    "cta": "Запросите доступ для команды. Пришлём инструкцию, как запустить первый тест.",
    "top": "Наверх",
    "instructions": {
      "title": "Как повторить ошибку",
      "intro": "По условиям переводы между своими рублёвыми счетами бесплатны.",
      "steps": [
        "Войдите в приложение. Откройте переводы между своими счетами.",
        "Укажите 1 000 ₽ для перевода со счёта •• 4821 на счёт •• 9014.",
        "До подтверждения проверьте сумму к списанию."
      ],
      "result": "Итого 1 050 ₽ вместо 1 000 ₽",
      "back": "К отчёту"
    },
    "guide": {
      "title": "Перед первым запуском",
      "items": [
        [
          "Устройство",
          "Для iOS установите Xcode и симулятор. Для Android — Android SDK и эмулятор."
        ],
        [
          "Запуск тестов",
          "В ZIP только приложение для Mac. Установите Python и модуль Explorer с зависимостями."
        ],
        [
          "Для локальных моделей",
          "Установите llama-server. На диске нужно около 6,3 ГБ для компактного пакета или 24,5 ГБ для полного."
        ],
        [
          "Как работают 13 ролей",
          "Для 11 ролей можно выбрать LLM. Две работают без модели — выполняют план и уточняют место нажатия."
        ]
      ],
      "done": "Понятно"
    },
    "form": {
      "intro": "Рассмотрим заявку и ответим на рабочую почту. Доступ выдаём по приглашению.",
      "email": "Рабочая почта",
      "submit": "Отправить заявку",
      "sending": "Отправляем заявку…",
      "error": "Укажите рабочую почту.",
      "edit": "Ввести адрес",
      "received": "Заявка принята",
      "response": "После рассмотрения заявки ответим на {email}.",
      "done": "Готово",
      "failed": "Заявка не отправлена",
      "retry": "Проверьте подключение и отправьте заявку ещё раз. Адрес остался в форме.",
      "back": "Вернуться к заявке"
    }
  },
  "en": {
    "name": "Markov",
    "nav": [
      "Sample report",
      "How it works",
      "Deployment",
      "For Mac"
    ],
    "compact": [
      "Report",
      "How it works",
      "Data",
      "Mac"
    ],
    "login": "Log in",
    "platform": "AI app testing for iOS and Android",
    "headline": [
      "Catch bugs",
      "before users do."
    ],
    "lead": [
      "The transfer should be free.",
      "See how Markov spots a $5 fee before you confirm."
    ],
    "demo": "View sample report",
    "request": "Request access",
    "hint": "No sign-up needed to view the report.",
    "shortHint": "No sign-up required",
    "report": "Why the $5 fee?",
    "transfer": "Transfer between accounts",
    "trace": [
      "Sign in",
      "Select two accounts",
      "Enter $100",
      "Check the fee"
    ],
    "finding": "A $5 fee instead of $0",
    "facts": [
      [
        "Requirement",
        "Transfers between your accounts are free."
      ],
      [
        "Actual",
        "Fee $5. Total $105."
      ]
    ],
    "details": "Steps to reproduce",
    "how": "How it works",
    "process": "From build to report",
    "steps": [
      {
        "title": "Add a build",
        "body": "Upload a ZIP with an iOS Simulator .app or an APK for the Android emulator.",
        "label": "iOS build",
        "value": "Transfer.app.zip"
      },
      {
        "title": "Define a scenario",
        "body": "Set the steps and expected result. Link a document to check it against the requirements.",
        "label": "Expected fee",
        "value": "$0"
      },
      {
        "title": "Review the findings",
        "body": "Open the screen map and show your developer exactly which step failed.",
        "label": "Fee on screen",
        "value": "$5"
      }
    ],
    "infra": "Where is data stored?",
    "cloud": "Cloud",
    "cloudText": "Builds, scenarios and reports are stored in the cloud. The agent downloads the build and runs the test on your Mac.",
    "requirements": "Mac requirements",
    "local": "On your infrastructure",
    "localText": "Host the server and test devices on your network. You control who can access builds, scenarios and reports.",
    "mac": "Mac app",
    "which": "Which Mac do I need?",
    "macBody": "Requires Apple Silicon and macOS 26 or later. Choose a mode based on your Mac’s memory. Models download separately.",
    "modes": [
      [
        "16+ GB",
        "Core only",
        "Explore without a language model"
      ],
      [
        "16+ GB",
        "Compact AI",
        "Gemma 4 E4B · 18 GB advised"
      ],
      [
        "36+ GB",
        "AI Only · 13 roles",
        "11 LLM roles and 2 code-only roles"
      ]
    ],
    "download": "Download Mac agent",
    "setup": "Setup guide",
    "next": "Now try your build.",
    "cta": "Request access for your team. We’ll email you instructions for your first test.",
    "top": "Back to top",
    "instructions": {
      "title": "Reproduce the issue",
      "intro": "Transfers between your own US dollar accounts should be free.",
      "steps": [
        "Sign in and select a transfer between your own accounts.",
        "Enter $100 from •• 4821 to •• 9014.",
        "Check the total before confirming the transfer."
      ],
      "result": "Total is $105 instead of $100",
      "back": "Back to report"
    },
    "guide": {
      "title": "Before your first run",
      "items": [
        [
          "Device",
          "For iOS, install Xcode and a simulator. For Android, install the Android SDK and an emulator."
        ],
        [
          "Test runner",
          "The ZIP contains only the Mac app. Install Python, Explorer and its dependencies separately."
        ],
        [
          "Local models",
          "Install llama-server. Allow about 6.3 GB on disk for the compact pack or 24.5 GB for the full pack."
        ],
        [
          "How the 13 roles work",
          "11 roles can use LLMs. Two work without a model to translate plans into commands and refine tap locations."
        ]
      ],
      "done": "Got it"
    },
    "form": {
      "intro": "Access is by invitation only. We’ll review your request and reply to your work email.",
      "email": "Work email",
      "submit": "Submit request",
      "sending": "Sending request…",
      "error": "Enter your work email.",
      "edit": "Enter email",
      "received": "Request received",
      "response": "We’ll review your request and reply to {email}.",
      "done": "Done",
      "failed": "Request not sent",
      "retry": "Check your connection, then try again. Your email is still in the form.",
      "back": "Back to request"
    }
  }
};

export type Copy = typeof content.ru;
