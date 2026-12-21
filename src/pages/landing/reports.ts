import { content } from "./content";

type Example = {
  category: string;
  report: string;
  transfer: string;
  trace: [string, string, string, string];
  finding: string;
  expected: string;
  actual: string;
  steps: [string, string, string];
  result: string;
  values: [string, string];
};

type Scenario = {
  id: string;
  file: string;
  ru: Example;
  en: Example;
};

// Illustrative fixtures. No production users or customer data.
const scenarios: Scenario[] = [
  {
    id: "shop", file: "Shop.apk",
    ru: {
      category: "Интернет-магазин", report: "Куда исчезла скидка?", transfer: "Покупка с промокодом",
      trace: ["Открыть корзину", "Ввести код SALE20", "Выбрать самовывоз", "Проверить итог"],
      finding: "Скидка пропала при самовывозе",
      expected: "Код SALE20 даёт скидку 20% при любом способе получения.",
      actual: "После выбора самовывоза цена вернулась к 2 000 ₽.",
      steps: ["Добавьте в корзину товар за 2 000 ₽.", "Введите SALE20 и убедитесь, что цена снизилась до 1 600 ₽.", "Выберите самовывоз и проверьте итоговую сумму."],
      result: "К оплате 2 000 ₽ вместо 1 600 ₽", values: ["1 600 ₽", "2 000 ₽"],
    },
    en: {
      category: "Shopping", report: "Where did the discount go?", transfer: "Checkout with a promo code",
      trace: ["Open the cart", "Apply SALE20", "Choose pickup", "Check the total"],
      finding: "Pickup removes the discount",
      expected: "SALE20 takes 20% off both delivery and pickup orders.",
      actual: "Choosing pickup resets the price to $50.",
      steps: ["Add a $50 item to your cart.", "Apply SALE20 and check that the price drops to $40.", "Choose store pickup and check the total."],
      result: "Total is $50 instead of $40", values: ["$40", "$50"],
    },
  },
  {
    id: "delivery", file: "Food.app.zip",
    ru: {
      category: "Доставка еды", report: "Когда привезут заказ?", transfer: "Доставка ко времени",
      trace: ["Добавить блюдо", "Выбрать 19:00", "Указать квартиру", "Проверить время"],
      finding: "Сбросилось время доставки",
      expected: "При уточнении адреса выбранное время доставки сохраняется.",
      actual: "После ввода номера квартиры выбрано «Как можно скорее».",
      steps: ["Добавьте блюдо и укажите адрес дома.", "Выберите доставку к 19:00.", "Допишите номер квартиры, сохраните адрес и вернитесь к заказу."],
      result: "Срочная доставка вместо 19:00", values: ["19:00", "Сразу"],
    },
    en: {
      category: "Food delivery", report: "When will dinner arrive?", transfer: "Scheduled delivery",
      trace: ["Add a meal", "Choose 7 PM", "Add a unit number", "Check the time"],
      finding: "Delivery switches to ASAP",
      expected: "Adding an apartment number keeps the scheduled time.",
      actual: "The checkout screen switches to “As soon as possible”.",
      steps: ["Add a meal and enter the street address.", "Schedule delivery for 7 PM.", "Add the apartment number, save the address and return to checkout."],
      result: "ASAP instead of 7 PM", values: ["7 PM", "ASAP"],
    },
  },
  {
    id: "travel", file: "Stay.apk",
    ru: {
      category: "Путешествия", report: "Где второй гость?", transfer: "Бронь отеля",
      trace: ["Выбрать даты", "Указать двух гостей", "Открыть номер", "Проверить бронь"],
      finding: "В брони остался один гость",
      expected: "Число гостей из поиска переносится в бронь.",
      actual: "В форме бронирования указан один взрослый.",
      steps: ["Выберите две ночи в отеле.", "Укажите двух взрослых и запустите поиск.", "Откройте двухместный номер и перейдите к оформлению."],
      result: "Один гость вместо двух", values: ["2 гостя", "1 гость"],
    },
    en: {
      category: "Travel", report: "Where’s the second guest?", transfer: "Hotel reservation",
      trace: ["Choose dates", "Select two adults", "Open a room", "Review the booking"],
      finding: "One guest is missing",
      expected: "The booking keeps the guest count from the search.",
      actual: "The booking form lists just one adult.",
      steps: ["Choose a two-night stay.", "Search for a room for two adults.", "Select a double room and review the guest count before booking."],
      result: "One guest instead of two", values: ["2 guests", "1 guest"],
    },
  },
  {
    id: "health", file: "Care.app.zip",
    ru: {
      category: "Медицина", report: "В какую клинику ехать?", transfer: "Запись к врачу",
      trace: ["Выбрать филиал", "Найти врача", "Выбрать время", "Сверить адрес"],
      finding: "В записи другой филиал",
      expected: "Врач принимает в выбранном филиале на Лесной.",
      actual: "На экране подтверждения указан адрес на Парковой.",
      steps: ["Выберите клинику на Лесной.", "Найдите врача, который принимает в двух филиалах.", "Выберите свободное время на Лесной и сверьте адрес перед записью."],
      result: "Парковая вместо Лесной", values: ["Лесная", "Парковая"],
    },
    en: {
      category: "Healthcare", report: "Which clinic is it?", transfer: "Doctor’s appointment",
      trace: ["Choose a clinic", "Find a doctor", "Pick a time", "Check the address"],
      finding: "The clinic address changed",
      expected: "The appointment stays at the selected Oak Street clinic.",
      actual: "The confirmation screen shows the Park Road clinic.",
      steps: ["Choose the clinic on Oak Street.", "Find a doctor who works at both clinics.", "Pick an Oak Street appointment and check the address before booking."],
      result: "Park Road instead of Oak Street", values: ["Oak Street", "Park Road"],
    },
  },
  {
    id: "learning", file: "Learn.apk",
    ru: {
      category: "Образование", report: "Почему урок не зачли?", transfer: "Прохождение курса",
      trace: ["Открыть курс", "Пройти третий урок", "Вернуться к курсу", "Проверить прогресс"],
      finding: "Прогресс не обновился",
      expected: "После успешного теста урок засчитывается сразу.",
      actual: "Тест пройден, но в списке завершены только два урока.",
      steps: ["Откройте курс из пяти уроков, где уже пройдены два.", "Пройдите тест третьего урока без ошибок.", "Нажмите «К курсу» и проверьте счётчик."],
      result: "Завершено 2 урока вместо 3", values: ["3 из 5", "2 из 5"],
    },
    en: {
      category: "Education", report: "Did the lesson count?", transfer: "Course progress",
      trace: ["Open a course", "Finish lesson 3", "Return to the course", "Check progress"],
      finding: "Progress didn’t update",
      expected: "Passing the quiz marks the lesson as complete immediately.",
      actual: "The course still shows only two completed lessons.",
      steps: ["Open a five-lesson course with two lessons complete.", "Answer every question correctly in the third quiz.", "Return to the course and check the progress indicator."],
      result: "2 lessons complete instead of 3", values: ["3 of 5", "2 of 5"],
    },
  },
  {
    id: "ride", file: "Ride.app.zip",
    ru: {
      category: "Такси", report: "Куда подъедет такси?", transfer: "Выбор места подачи",
      trace: ["Найти вокзал", "Выбрать вход № 3", "Сменить тариф", "Сверить точку подачи"],
      finding: "Точка подачи сбросилась",
      expected: "При смене тарифа место встречи остаётся прежним.",
      actual: "На карте снова отмечен главный вход № 1.",
      steps: ["Выберите вокзал с несколькими входами.", "Укажите вход № 3 как место встречи.", "Смените тариф с «Эконом» на «Комфорт» и проверьте метку на карте."],
      result: "Вход № 1 вместо входа № 3", values: ["Вход № 3", "Вход № 1"],
    },
    en: {
      category: "Ride booking", report: "Where will the driver stop?", transfer: "Pickup point",
      trace: ["Find the station", "Pick entrance 3", "Switch ride type", "Check pickup"],
      finding: "The pickup point resets",
      expected: "Changing ride type keeps the chosen pickup point.",
      actual: "The map pin moves back to the main entrance.",
      steps: ["Choose a station with multiple entrances.", "Set entrance 3 as the pickup point.", "Switch from Economy to Comfort and check the pin on the map."],
      result: "Entrance 1 instead of entrance 3", values: ["Entrance 3", "Entrance 1"],
    },
  },
  {
    id: "video", file: "Watch.apk",
    ru: {
      category: "Онлайн-кинотеатр", report: "Почему фильм начался заново?", transfer: "Продолжение просмотра",
      trace: ["Открыть фильм", "Поставить на паузу", "Закрыть плеер", "Продолжить просмотр"],
      finding: "Плеер забыл позицию",
      expected: "«Продолжить» возвращает к моменту остановки.",
      actual: "Фильм начинается с первой секунды.",
      steps: ["Откройте фильм и дойдите до отметки 12:30.", "Поставьте фильм на паузу и вернитесь в каталог.", "В разделе «Смотрю» нажмите «Продолжить» и проверьте таймер."],
      result: "00:00 вместо 12:30", values: ["12:30", "00:00"],
    },
    en: {
      category: "Streaming", report: "Why did the movie restart?", transfer: "Resume playback",
      trace: ["Open a movie", "Pause playback", "Close the player", "Resume the movie"],
      finding: "The player lost your place",
      expected: "Resume picks up where you paused.",
      actual: "Playback starts at the beginning.",
      steps: ["Play a movie up to 12:30.", "Pause and return to the catalog.", "Choose Resume under Continue Watching and check the timer."],
      result: "00:00 instead of 12:30", values: ["12:30", "00:00"],
    },
  },
  {
    id: "fitness", file: "Fit.app.zip",
    ru: {
      category: "Фитнес", report: "Почему цель не достигнута?", transfer: "Дневная цель",
      trace: ["Задать цель", "Записать тренировку", "Открыть сводку", "Проверить статус"],
      finding: "Ровно 30 минут не засчитаны",
      expected: "Цель достигнута при 30 минутах активности или больше.",
      actual: "Сводка показывает 30 из 30 минут, а цель ещё открыта.",
      steps: ["Выберите день без записей и задайте цель 30 минут.", "Вручную добавьте одну тренировку длительностью ровно 30 минут.", "Сохраните её и откройте дневную сводку."],
      result: "30 из 30 минут, цель не достигнута", values: ["Да", "Нет"],
    },
    en: {
      category: "Fitness", report: "Why is the goal still open?", transfer: "Daily activity goal",
      trace: ["Set a goal", "Log a workout", "Open the summary", "Check the status"],
      finding: "Exactly 30 minutes don’t count",
      expected: "30 minutes or more should complete the daily goal.",
      actual: "The summary shows 30 of 30 minutes but the goal is still open.",
      steps: ["Choose a day with no activity and set a 30-minute goal.", "Manually log one workout lasting exactly 30 minutes.", "Save it and open the daily summary."],
      result: "30 of 30 minutes, goal still open", values: ["Yes", "No"],
    },
  },
  {
    id: "tickets", file: "Tickets.apk",
    ru: {
      category: "Билеты", report: "Какие места в заказе?", transfer: "Билеты на концерт",
      trace: ["Открыть схему зала", "Выбрать два места", "Заменить одно место", "Проверить заказ"],
      finding: "В заказ вернулось старое место",
      expected: "В заказ попадают только места, отмеченные на схеме.",
      actual: "На схеме выбраны места 8 и 9, в заказе остались 7 и 8.",
      steps: ["Выберите места 7 и 8 в одном ряду.", "Снимите выделение с места 7 и выберите место 9.", "Перейдите к оплате и сверьте номера мест."],
      result: "Места 7 и 8 вместо 8 и 9", values: ["8 и 9", "7 и 8"],
    },
    en: {
      category: "Ticketing", report: "Which seats are in the cart?", transfer: "Concert tickets",
      trace: ["Open the seat map", "Choose two seats", "Change one seat", "Review the order"],
      finding: "The old seat is back",
      expected: "The order includes only the seats selected on the map.",
      actual: "The map shows seats 8 and 9 but checkout still lists 7 and 8.",
      steps: ["Select seats 7 and 8 in the same row.", "Deselect seat 7 and choose seat 9.", "Continue to checkout and check both seat numbers."],
      result: "Seats 7 and 8 instead of 8 and 9", values: ["8 and 9", "7 and 8"],
    },
  },
];

export const reportIds = [...scenarios.map(s => s.id), "bank"];

export function sampleReports(lang: keyof typeof content) {
  const t = content[lang];
  const en = lang === "en";
  const bank = {
    category: en ? "Banking" : "Банк", report: t.report, transfer: t.transfer,
    trace: t.trace, finding: t.finding, facts: t.facts, instructions: t.instructions,
    steps: t.steps, device: "iOS Simulator",
  };
  return [...scenarios.map(s => {
    const e = s[lang];
    const android = s.file.endsWith(".apk");
    return {
      ...e,
      device: android ? "Android Emulator" : "iOS Simulator",
      facts: [[t.facts[0][0], e.expected], [t.facts[1][0], e.actual]],
      instructions: { ...t.instructions, intro: e.expected, steps: e.steps, result: e.result },
      steps: [
        { ...t.steps[0], label: android ? (en ? "Android build" : "Сборка для Android") : t.steps[0].label, value: s.file },
        { ...t.steps[1], label: en ? "Expected" : "Ожидается", value: e.values[0] },
        { ...t.steps[2], label: en ? "On screen" : "На экране", value: e.values[1] },
      ],
    };
  }), bank];
}
