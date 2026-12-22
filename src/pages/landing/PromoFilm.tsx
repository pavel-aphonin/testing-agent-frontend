import { useState } from "react";
import english from "./films/markov-en.mp4?url";
import russian from "./films/markov-ru.mp4?url";

export function PromoFilm({ lang }: { lang: "ru" | "en" }) {
  const [failed, setFailed] = useState(false);
  const en = lang === "en";
  const src = en ? english : russian;
  return <>
    <h2 id="lp-title">{en ? "Markov in action" : "Марков в действии"}</h2>
    {failed ? (
      <div className="lp-film-error" role="alert">
        <p>{en ? "The video couldn't be played." : "Не удалось воспроизвести видео."}</p>
        <a className="pill secondary" href={src} download>{en ? "Download video" : "Скачать видео"}</a>
      </div>
    ) : (
      <video aria-labelledby="lp-title" lang={lang} src={src} controls autoPlay playsInline
        onError={() => setFailed(true)} />
    )}
  </>;
}
