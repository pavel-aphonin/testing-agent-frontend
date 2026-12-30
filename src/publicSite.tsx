import { tracedFetch } from "@/observability/http";
import { initSentry } from "@/observability/sentry";
import "antd/dist/reset.css";
import "@/polish.css";
import { useEffect, useLayoutEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { brandingAssetUrl, resolveApiBaseUrl } from "@/api/base";
import { useResolvedTheme } from "@/hooks/useResolvedTheme";
import { rememberLanguage, resolveInitialLang } from "@/i18n/preference";
import { LandingPage } from "@/pages/LandingPage";
import type { BrandingRead } from "@/types";

initSentry();

function PublicSite() {
  const [lang, setLang] = useState(resolveInitialLang);
  const [brand, setBrand] = useState<BrandingRead>();
  useResolvedTheme();

  useLayoutEffect(() => {
    document.getElementById("ta-boot-splash")?.remove();
  }, []);

  useEffect(() => {
    // Paint the default brand immediately. Custom branding is public and optional.
    const controller = new AbortController();
    tracedFetch(resolveApiBaseUrl().replace(/\/$/, "") + "/api/branding", {
      credentials: "omit", signal: controller.signal, priority: "low",
    }).then(async response => {
      if (!response.ok) return;
      const data: BrandingRead = await response.json();
      if (controller.signal.aborted) return;
      setBrand(data);
      const icon = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
      const href = brandingAssetUrl(data.favicon_path);
      if (icon && href) {
        icon.removeAttribute("type");
        icon.href = href;
      }
    }).catch(() => { /* Keep the built-in logo when the service is unavailable. */ });
    return () => controller.abort();
  }, []);

  function toggleLanguage() {
    const next = lang === "ru" ? "en" : "ru";
    rememberLanguage(next);
    setLang(next);
  }

  const name = lang === "ru" ? "Марков" : "Markov";
  return <LandingPage currentLang={lang} toggleLanguage={toggleLanguage} branding={{
    productName: brand?.product_name?.trim() || name,
    shortName: brand?.short_name?.trim() || name,
    logoUrl: brandingAssetUrl(brand?.logo_path),
    logoBackUrl: brandingAssetUrl(brand?.logo_back_path),
  }} />;
}

createRoot(document.getElementById("root")!).render(<PublicSite />);
