import { screenFor } from "./Screens";
import { Orbit } from "./Orbit";
import { asset, type Palette } from "./art";
import "./transfer.css";

// The phone and both annotations share one proportional illustration canvas.
export function Transfer({ theme, en, id, title, expected, actual }: {
  theme: Palette; en: boolean; id: string; title: string; expected: string; actual: string;
}) {
  const screen = screenFor(id, en);
  return (
    <div className="transfer" aria-hidden="true">
      <div className="light1">
        <div className="label2">
          <picture>
            <source media="(max-width: 739px)" srcSet={asset(theme, "SmallLight")} />
            <img alt="" src={asset(theme, "Light")} />
          </picture>
        </div>
      </div>
      <div className="light3">
        <div className="label4">
          <picture>
            <source media="(max-width: 739px)" srcSet={asset(theme, "SmallLight1")} />
            <img alt="" src={asset(theme, "Light1")} />
          </picture>
        </div>
      </div>
      <div className="light5">
        <div className="label6">
          <picture>
            <source media="(max-width: 739px)" srcSet={asset(theme, "SmallLight2")} />
            <img alt="" src={asset(theme, "Light2")} />
          </picture>
        </div>
      </div>
      <div className="point7"><Orbit theme={theme} responsive /></div>
      <div className="point8"><Orbit theme={theme} outer responsive /></div>
      <div className="ios9">
        <div className="ios10">
          <div className="point11">
            <picture>
              <source media="(max-width: 739px)" srcSet={asset(theme, "SmallPoint2")} />
              <img alt="" src={asset(theme, "Point2")} />
            </picture>
          </div>
          <div className="island12" />
          <p className="label13">
            9:41
          </p>
          <div className="signal14" />
          <div className="signal15" />
          <div className="signal16" />
          <div className="signal17" />
          <div className="battery18" />
          <div className="batterylevel19" />
          <div className="iconback20">
            <picture>
              <source media="(max-width: 739px)" srcSet={asset(theme, "SmallBack")} />
              <img alt="" src={asset(theme, "Back")} />
            </picture>
          </div>
          {screen ? <>
            <p className="label21">{screen.title}</p>
            {screen.art}
            <div className="screen-details"><strong>{screen.item}</strong><span>{screen.option}</span></div>
            <div className="fee32"><p className="label33">{screen.field}</p><p className="label34">{actual}</p></div>
            <p className="label35">{screen.note}</p>
            <div className="confirmation37"><p className="label38">{screen.action}</p></div>
          </> : <>
          <p className="label21">
            {en ? "Transfer" : "Перевод"}
          </p>
          <p className="label22">
            {en ? "$100" : "1 000 ₽"}
          </p>
          <p className="label23">
            {en ? "Between my accounts" : "Между своими счетами"}
          </p>
          <div className="accounts24">
            <div className="card25">
              <picture>
                <source media="(max-width: 739px)" srcSet={asset(theme, "SmallCard")} />
                <img alt="" src={asset(theme, "Card")} />
              </picture>
            </div>
            <p className="label26">
              {en ? "From" : "Откуда"}
            </p>
            <p className="label27">
              •• 4821
            </p>
            <div className="divider28" />
            <div className="card29">
              <picture>
                <source media="(max-width: 739px)" srcSet={asset(theme, "SmallCard1")} />
                <img alt="" src={asset(theme, "Card1")} />
              </picture>
            </div>
            <p className="label30">
              {en ? "To" : "Куда"}
            </p>
            <p className="label31">
              •• 9014
            </p>
          </div>
          <div className="fee32">
            <p className="label33">
              {en ? "Fee" : "Комиссия"}
            </p>
            <p className="label34">
              {en ? "$5" : "50 ₽"}
            </p>
          </div>
          <p className="label35">
            {en ? "Total" : "Итого"}
          </p>
          <p className="label36">
            {en ? "$105" : "1 050 ₽"}
          </p>
          <div className="confirmation37">
            <p className="label38">
              {en ? "Confirm" : "Подтвердить"}
            </p>
          </div>
          </>}
          <div className="home39" />
        </div>
      </div>
      <div className="run40">
        <div className="brand41">
          <p className="label42">
            {en ? "M" : "М"}
          </p>
        </div>
        <p className="label43">
          {en ? "Markov" : "Марков"}
        </p>
        <div className="example44">
          <p className="label45">
            {en ? "Example" : "Пример"}
          </p>
        </div>
        <p className="label46">
          {title}
        </p>
        <div className="point47">
          <picture>
            <source media="(max-width: 739px)" srcSet={asset(theme, "SmallPoint3")} />
            <img alt="" src={asset(theme, "Point3")} />
          </picture>
        </div>
        <div className="iconok48">
          <picture>
            <source media="(max-width: 739px)" srcSet={asset(theme, "SmallOk")} />
            <img alt="" src={asset(theme, "Ok")} />
          </picture>
        </div>
        <div className="divider49" />
        <div className="point50">
          <picture>
            <source media="(max-width: 739px)" srcSet={asset(theme, "SmallPoint3")} />
            <img alt="" src={asset(theme, "Point3")} />
          </picture>
        </div>
        <div className="iconok51">
          <picture>
            <source media="(max-width: 739px)" srcSet={asset(theme, "SmallOk1")} />
            <img alt="" src={asset(theme, "Ok1")} />
          </picture>
        </div>
        <div className="divider52" />
        <div className="point53">
          <picture>
            <source media="(max-width: 739px)" srcSet={asset(theme, "SmallPoint3")} />
            <img alt="" src={asset(theme, "Point3")} />
          </picture>
        </div>
        <div className="iconok54">
          <picture>
            <source media="(max-width: 739px)" srcSet={asset(theme, "SmallOk2")} />
            <img alt="" src={asset(theme, "Ok2")} />
          </picture>
        </div>
        <div className="divider55" />
        <div className="point56">
          <picture>
            <source media="(max-width: 739px)" srcSet={asset(theme, "SmallPoint4")} />
            <img alt="" src={asset(theme, "Point4")} />
          </picture>
        </div>
        <div className="iconcross57">
          <picture>
            <source media="(max-width: 739px)" srcSet={asset(theme, "SmallCross")} />
            <img alt="" src={asset(theme, "Cross")} />
          </picture>
        </div>
      </div>
      <div className="vector58">
        <picture>
          <source media="(max-width: 739px)" srcSet={asset(theme, "SmallVector")} />
          <img alt="" src={asset(theme, "Vector")} />
        </picture>
      </div>
      <div className="point59">
        <picture>
          <source media="(max-width: 739px)" srcSet={asset(theme, "SmallPoint5")} />
          <img alt="" src={asset(theme, "Point5")} />
        </picture>
      </div>
      <div className="mismatch60">
        <div className="iconbug61">
          <picture>
            <source media="(max-width: 739px)" srcSet={asset(theme, "SmallBug")} />
            <img alt="" src={asset(theme, "Bug")} />
          </picture>
        </div>
        <p className="label62">
          {en ? "Mismatch" : "Расхождение"}
        </p>
        <p className="label63">
          {screen?.issue ?? (en ? "Transfer fee" : "Комиссия за перевод")}
        </p>
        <div className="divider64" />
        <p className="label65">
          {en ? "Expected" : "По условиям"}
        </p>
        <p className="label66">
          {expected}
        </p>
        <p className="label67">
          {en ? "Actual" : "На экране"}
        </p>
        <p className="label68">
          {actual}
        </p>
      </div>
    </div>
  );
}
