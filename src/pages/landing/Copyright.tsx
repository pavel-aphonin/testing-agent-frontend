export function Copyright({ en }: { en: boolean }) {
  return <small className="lp-legal">
    © <a href="https://artel-ai.studio/">{en ? "Artel AI" : "Артель"}</a>, {new Date().getFullYear()}
  </small>;
}
