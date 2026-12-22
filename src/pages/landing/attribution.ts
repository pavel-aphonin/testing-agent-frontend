// Public links keep their query through hash navigation. Read only this visit,
// so an untagged return visit never inherits an earlier campaign or another tab.
export function readPromoAttribution(search: string) {
  const params = new URLSearchParams(search);
  const field = (key: string) => {
    const values = params.getAll(key);
    return values.length === 1 ? values[0].trim().toLowerCase() : "";
  };
  const campaign = field("utm_campaign");
  if (campaign !== "markov_vertical") return undefined;

  const content = field("utm_content");
  const medium = field("utm_medium");
  // The first release of the kit did not include utm_source.
  const source = params.has("utm_source") ? field("utm_source") : "unknown";
  if (!/^[a-z0-9][a-z0-9_-]{0,47}$/.test(source)) return undefined;
  const shared = medium === "qr" && source === "qr" && /^(ru|en)-qr$/.test(content);
  const social = medium === "social" && source !== "qr" && /^(ru|en)-(a|b)$/.test(content);
  if (!shared && !social) return undefined;

  return {
    utm_source: source,
    utm_medium: medium,
    utm_campaign: campaign,
    utm_content: content,
  };
}
