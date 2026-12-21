import { useSwitchLanguage } from "@/components/LanguageSwitcher";
import { useBranding } from "@/hooks/useBranding";
import { LandingPage } from "./LandingPage";

// Preserve account preferences when the app router navigates back to the site.
export function ConsoleLanding() {
  const { currentLang, toggleLanguage } = useSwitchLanguage();
  const branding = useBranding();
  return <LandingPage currentLang={currentLang} toggleLanguage={toggleLanguage} branding={branding} />;
}
