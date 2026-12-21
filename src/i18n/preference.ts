export function resolveInitialLang(): "en" | "ru" {
  try {
    const saved = localStorage.getItem("ta-language");
    if (localStorage.getItem("ta-language-explicit") && (saved === "en" || saved === "ru")) {
      return saved;
    }
    if (!localStorage.getItem("ta-language-explicit")) {
      localStorage.setItem("ta-language", "ru");
    }
  } catch {
    /* ignore storage errors */
  }
  return "ru";
}

export function rememberLanguage(lang: "ru" | "en") {
  try {
    localStorage.setItem("ta-language", lang);
    localStorage.setItem("ta-language-explicit", "1");
  } catch {
    // The switch still works with storage disabled.
  }
}
