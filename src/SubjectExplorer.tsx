import { useState } from "react";
import { content, Language, STUDENT_URL } from "./siteContent";
import { subjectImages } from "./subjectImages";
import "./SubjectExplorer.css";

const subjectTypes = ["languages", "school", "school", "languages", "development", "development", "languages", "school", "development"];
const copy = {
  ru: { preview: "Рассмотреть направление", hint: "Выберите предмет, чтобы познакомиться с направлением", online: "Онлайн-занятия", format: "С поддержкой волонтёра-наставника", descriptions: [
    "Чтение, грамматика и разговорная практика.",
    "От понятного условия задачи — к самостоятельному решению.",
    "События, люди и связи, которые помогают понимать прошлое.",
    "Казахская речь, чтение и работа с текстами.",
    "Позиции, комбинации и умение думать на ход вперёд.",
    "Наблюдение, форма и пространство для творческих проб.",
    "Внимательное чтение, грамотность и выразительная речь.",
    "Цифровые инструменты и знакомство с технологиями.",
    "Закономерности, головоломки и поиск обоснованного ответа.",
  ] },
  kz: { preview: "Бағытпен танысу", hint: "Бағытпен танысу үшін пәнді таңдаңыз", online: "Онлайн сабақтар", format: "Ерікті тәлімгердің қолдауымен", descriptions: [
    "Оқу, грамматика және сөйлеу тәжірибесі.",
    "Есептің шартын түсінуден өз бетінше шешуге дейін.",
    "Өткенді түсінуге көмектесетін оқиғалар, тұлғалар және байланыстар.",
    "Қазақша сөйлеу, оқу және мәтіндермен жұмыс.",
    "Позициялар, комбинациялар және бір жүріс алға ойлау.",
    "Бақылау, пішін және шығармашылық ізденіске арналған кеңістік.",
    "Мұқият оқу, сауаттылық және мәнерлі сөйлеу.",
    "Цифрлық құралдар және технологиялармен танысу.",
    "Заңдылықтар, басқатырғыштар және негізделген жауап іздеу.",
  ] },
  en: { preview: "Explore this subject", hint: "Choose a subject to take a closer look", online: "Online lessons", format: "With a volunteer mentor by your side", descriptions: [
    "Reading, grammar and conversation practice.",
    "From understanding a problem to finding your own solution.",
    "Events, people and connections that help us understand the past.",
    "Speaking Kazakh, reading and working with texts.",
    "Positions, combinations and thinking one move ahead.",
    "Observation, form and space to try creative ideas.",
    "Close reading, clear writing and expressive speech.",
    "Digital tools and an introduction to technology.",
    "Patterns, puzzles and the search for a reasoned answer.",
  ] },
};

export function SubjectExplorer({ language }: { language: Language }) {
  const text = content[language], t = copy[language];
  const [filter, setFilter] = useState("all");
  const [selected, setSelected] = useState(0);
  const visible = text.subjects.map((_, i) => i).filter(i => filter === "all" || subjectTypes[i] === filter);
  const active = visible.includes(selected) ? selected : visible[0];
  const photograph = subjectImages[active];
  return <section className="section subjects-section subject-catalog" id="subjects" aria-labelledby="subjects-heading">
    <div className="wrap">
      <div className="section-heading heading-split">
        <div><p className="eyebrow">{text.subjectsLabel}</p><h2 id="subjects-heading">{text.subjectsTitle}</h2></div>
        <p>{text.subjectsText}</p>
      </div>
      <div className="filter-row" role="group" aria-label={text.all}>
        {[["all", text.all], ["languages", text.languageFilter], ["development", text.developmentFilter]].map(([value, label]) =>
          <button key={value} aria-pressed={filter === value} onClick={() => setFilter(value)}>{label}{value === "all" && <span>09</span>}</button>,
        )}
      </div>
      <div className="subject-explorer">
        <p className="subject-explorer-hint" id="subject-explorer-hint">{t.hint}</p>
        <div className="subjects-grid subject-index" data-filter={filter}>
          {visible.map(i => <div className={`subject-choice ${active === i ? "is-selected" : ""}`} key={i}>
            <button className="subject-select" aria-pressed={active === i} aria-controls="subject-preview" onClick={() => setSelected(i)}
              onFocus={() => setSelected(i)} onPointerEnter={event => { if (event.pointerType === "mouse") setSelected(i); }}>
              <span className="subject-index-number" aria-hidden="true">{String(i + 1).padStart(2, "0")}</span>
              <span className="subject-index-title">{text.subjects[i]}</span>
            </button>
            <a className="subject-apply" href={STUDENT_URL} target="_blank" rel="noopener noreferrer" aria-label={`${text.choose}: ${text.subjects[i]}`}><span aria-hidden="true">↗</span></a>
            {active === i && <article className="subject-feature" id="subject-preview" data-subject={photograph.id} aria-label={`${t.preview}: ${text.subjects[i]}`}>
              <img className="subject-feature-image" src={photograph.file} alt={photograph.alt[language]} width={photograph.width} height={photograph.height} loading="lazy" decoding="async" />
              <div className="subject-feature-shade" aria-hidden="true" />
              <p className="subject-feature-group">{text.subjectGroups[i]}</p>
              <div className="subject-feature-copy" aria-live="polite">
                <h3>{text.subjects[i]}</h3><p>{t.descriptions[i]}</p>
                <div className="subject-feature-format"><span>{t.online}</span><span>{t.format}</span></div>
              </div>
            </article>}
          </div>)}
        </div>
      </div>
    </div>
  </section>;
}
