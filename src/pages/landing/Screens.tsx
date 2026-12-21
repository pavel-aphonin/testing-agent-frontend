// Individual illustrations drawn to the same 240 × 102 viewport inside the device.
const scenes = {
  shop: <g>
    <ellipse cx="120" cy="89" rx="57" ry="5" fill="#494d87" opacity=".17"/>
    <path d="M85 54v-8a35 35 0 0 1 70 0v8" fill="none" stroke="#282841" strokeWidth="10"/>
    <path d="M85 45a35 35 0 0 1 70 0" fill="none" stroke="#77799c" strokeWidth="4"/>
    {[0,1].map(i=><g key={i} transform={i ? "translate(240 0) scale(-1 1)" : undefined}>
      <rect x="73" y="46" width="22" height="37" rx="10" fill="#44436b" transform="rotate(-10 84 64)"/>
      <rect x="85" y="39" width="17" height="48" rx="8" fill="#21223b" transform="rotate(-10 94 64)"/>
      <path d="M78 57q-1 8 3 16" stroke="#b2b6e7" strokeWidth="3" strokeLinecap="round"/>
    </g>)}
    <g transform="rotate(-12 183 23)"><rect x="164" y="12" width="48" height="23" rx="10" fill="#b82c22"/><text x="188" y="28" fill="white" fontSize="14" fontWeight="700" textAnchor="middle">−20%</text></g>
  </g>,
  delivery: <g>
    <ellipse cx="120" cy="52" rx="71" ry="47" fill="#fffcf4"/>
    <ellipse cx="120" cy="52" rx="60" ry="38" fill="#ffc671"/>
    <ellipse cx="120" cy="52" rx="53" ry="32" fill="#ff974d"/>
    {[[89,46],[119,69],[134,36],[151,57],[107,33]].map(([x,y])=><circle key={x} cx={x} cy={y} r="10" fill="#c63a22" stroke="#ffce8f" strokeWidth="2"/>)}
    <path d="M94 70q-4-22 16-17-2 16-16 17m49 9q-18-6-12-18 18 0 12 18m-33-37q20-7 15 10-14 3-15-10" fill="#317855"/>
  </g>,
  travel: <g>
    <circle cx="175" cy="34" r="24" fill="#fff4b7"/>
    <path d="M0 77L64 17l42 40 17-18 75 63H0" fill="#7488ac"/>
    <path d="m38 42 26-25 27 26-20-8-10 8-9-8" fill="#fff"/>
    <path d="M0 77q56-31 125 0t115-19v44H0" fill="#29716e"/>
    <path d="M102 99V64l30-21 30 21v35" fill="#fff5da"/>
    <path d="M96 70l36-28 36 28" fill="none" stroke="#c44526" strokeWidth="8"/>
    <path d="M124 99V77h16v22" fill="#693e32"/>
  </g>,
  health: <g>
    <rect x="82" y="13" width="76" height="77" rx="13" fill="#fff"/>
    <path d="M120 25v24m-12-12h24" stroke="#db443c" strokeWidth="9" strokeLinecap="round"/>
    <path d="M0 64h62l11-18 13 38 11-20h36l10-9 13 17 9-8h75" fill="none" stroke="#138075" strokeWidth="4" strokeLinejoin="round"/>
  </g>,
  learning: <g>
    <path d="M47 30q43-17 73 2 30-19 73-2v59q-39-14-73 4-34-18-73-4" fill="#5456ae"/>
    <path d="M54 21q37-13 66 4v61q-28-18-66-5" fill="white"/>
    <path d="M186 21q-37-13-66 4v61q28-18 66-5" fill="#f6f3ff"/>
    <path d="M65 36q24-7 44 3m-44 9q24-7 44 3m-44 9q21-6 31-1" fill="none" stroke="#adaade" strokeWidth="4"/>
    <path d="m136 50 10 10 22-25" stroke="#208265" strokeWidth="7" fill="none" strokeLinecap="round" strokeLinejoin="round"/>
  </g>,
  ride: <g>
    <path d="M40 0l40 102M106 0l59 102M205 0l-58 102M0 80L240 9M0 28l240 48" fill="none" stroke="#fff" strokeWidth="11"/>
    <path d="M35 69l61 12 19-31 50-15" stroke="#305bca" strokeWidth="5" fill="none" strokeLinejoin="round"/>
    <circle cx="35" cy="69" r="7" fill="#305bca" stroke="white" strokeWidth="3"/>
    <path d="M165 54s-17-15-17-28a17 17 0 1 1 34 0q0 13-17 28" fill="#d53626"/><circle cx="165" cy="26" r="7" fill="#fff"/>
  </g>,
  video: <g>
    <path d="M0 0h240v102H0" fill="#302653"/>
    <circle cx="159" cy="46" r="42" fill="#ed8967"/><path d="M0 73l48-47 41 45 27-18 23 17 63-43 38 30v45H0" fill="#554083"/>
    <path d="m0 83 71-21 35 14 67-21 67 20v27H0" fill="#201d44"/>
    <circle cx="120" cy="46" r="22" fill="#151831bb"/><path d="M114 35v22l17-11" fill="white"/>
    <path d="M16 90h208" stroke="#afacc6" strokeWidth="3"/><circle cx="16" cy="90" r="5" fill="white"/>
  </g>,
  fitness: <g transform="rotate(-90 120 51)" fill="none" strokeWidth="10" strokeLinecap="round">
    <circle cx="120" cy="51" r="40" stroke="#dd2955"/><circle cx="120" cy="51" r="27" stroke="#2a906c" strokeDasharray="138 40"/><circle cx="120" cy="51" r="14" stroke="#3469d3" strokeDasharray="56 40"/>
  </g>,
  tickets: <g transform="rotate(-9 120 50)">
    <rect x="47" y="19" width="146" height="64" rx="10" fill="#633cb6"/>
    <path d="M150 19v64" stroke="white" strokeDasharray="4 4" strokeWidth="2"/>
    <path d="m92 29 7 14 16 2-12 11 3 16-14-8-14 8 3-16-12-11 16-2z" fill="#ffe599"/>
    <path d="M165 30v42m6-42v42m7-42v42" stroke="white" strokeWidth="3"/>
  </g>,
};

type ScreenCopy = [title: string, item: string, option: string, field: string, note: string, action: string, issue: string];
const copy: Record<keyof typeof scenes, [string, ScreenCopy, ScreenCopy]> = {
  shop: ["#dce2ff", ["Заказ","Наушники","Самовывоз","К оплате","Промокод SALE20","Оплатить","Сумма со скидкой"], ["Checkout","Headphones","Store pickup","Total","Promo code SALE20","Pay","Discounted total"]],
  delivery: ["#ffe1bc", ["Доставка","Маргарита","Квартира 12","Когда","Выбрано 19:00","Заказать","Время доставки"], ["Delivery","Margherita","Unit 12","Delivery","Scheduled for 7 PM","Order","Delivery time"]],
  travel: ["#bbdcff", ["Бронирование","Номер на двоих","2 ночи","Гости","Завтрак включён","Забронировать","Число гостей"], ["Booking","Double room","2 nights","Guests","Breakfast included","Book now","Guest count"]],
  health: ["#c8f2e6", ["Запись","Консультация","Сегодня, 15:30","Филиал","Приём в клинике","Записаться","Адрес клиники"], ["Appointment","Consultation","Today, 3:30 PM","Clinic","In person","Book visit","Clinic address"]],
  learning: ["#e1ddff", ["Мой курс","Урок 3","Тест пройден","Пройдено","Все ответы верны","Продолжить","Прогресс курса"], ["My course","Lesson 3","Quiz passed","Progress","All answers correct","Continue","Course progress"]],
  ride: ["#d4e8d3", ["Поездка","Вокзал","Комфорт","Подача","Через 4 минуты","Вызвать такси","Место встречи"], ["Ride","Train station","Comfort","Pickup","4 minutes away","Request ride","Pickup point"]],
  video: ["#302653", ["Кинозал","За горизонтом","1 ч 42 мин","Позиция","Смотрю","Продолжить","Позиция в фильме"], ["Cinema","Beyond","1 h 42 min","Playback","Continue watching","Resume","Playback time"]],
  fitness: ["#e1eaff", ["Активность","Тренировка","30 минут","Цель достигнута","30 из 30 минут","Подробнее","Цель достигнута?"], ["Activity","Workout","30 min","Goal reached","30 of 30 minutes","Details","Goal reached?"]],
  tickets: ["#f5dcff", ["Билеты","Концерт","Ряд 5","Места","2 билета","К оплате","Номера мест"], ["Tickets","Concert","Row 5","Seats","2 tickets","Checkout","Seat numbers"]],
};

export function screenFor(id: string, en: boolean) {
  if (!Object.hasOwn(scenes, id)) return null;
  const key = id as keyof typeof scenes;
  const [title, item, option, field, note, action, issue] = copy[key][en ? 2 : 1];
  return { title, item, option, field, note, action, issue, art: (
    <svg viewBox="0 0 240 102" className="sample-art" style={{ background: copy[key][0] }}>{scenes[key]}</svg>
  ) };
}
