import { Language } from "./siteContent";

const copy = {
  ru: { label: "Из жизни ÜIREN", title: "Вот как проходят наши занятия", body: "Созваниваемся, разбираем сложное, пробуем ещё раз. А иногда учимся через игру.", game: "Онлайн-встреча и интерактивная игра", english: "Урок английского: разбираем Present Perfect Continuous", maths: "Математика: решаем вместе на онлайн-доске", privacy: "Лица, имена и данные встреч скрыты.", gameAlt: "Фрагмент онлайн-встречи с интерактивной игрой; участники обезличены", englishAlt: "На экране ноутбука — объяснение английской грамматики; лица и данные встречи скрыты", mathsAlt: "Онлайн-доска с рукописным решением арифметических примеров" },
  kz: { label: "ÜIREN өмірінен", title: "Сабақтарымыз осылай өтеді", body: "Бейнеқоңырауда кездесеміз, күрделі тақырыптарды талдаймыз, қайта байқап көреміз. Кейде ойын арқылы үйренеміз.", game: "Онлайн кездесу және интерактивті ойын", english: "Ағылшын сабағы: Present Perfect Continuous тақырыбын талдаймыз", maths: "Математика: онлайн тақтада бірге есеп шығарамыз", privacy: "Беттер, есімдер және кездесу деректері жасырылған.", gameAlt: "Интерактивті ойыны бар онлайн кездесу; қатысушылардың жеке деректері жасырылған", englishAlt: "Ноутбук экранында ағылшын грамматикасы түсіндірілуде; беттер мен кездесу деректері жасырылған", mathsAlt: "Арифметикалық есептердің қолжазба шешімі бар онлайн тақта" },
  en: { label: "Life at ÜIREN", title: "A look inside our lessons", body: "We meet online, work through the tricky parts and try again. Sometimes, we learn through play.", game: "An online meeting and an interactive game", english: "English lesson: working through the Present Perfect Continuous", maths: "Maths: solving problems together on an online whiteboard", privacy: "Faces, names and meeting details are hidden.", gameAlt: "An online meeting alongside an interactive game; participants are anonymised", englishAlt: "An English grammar lesson on a laptop; faces and meeting details are hidden", mathsAlt: "An online whiteboard with handwritten arithmetic solutions" },
};

export function LessonSection({ language }: { language: Language }) {
  const t = copy[language];
  return <section className="section lesson-section" id="lessons" aria-labelledby="lessons-heading">
    <div className="wrap">
      <div className="lesson-heading">
        <div><p className="eyebrow">{t.label}</p><h2 id="lessons-heading">{t.title}</h2></div>
        <p>{t.body}</p>
      </div>
      <div className="lesson-editorial">
        <figure className="lesson-main"><img src="/Uiren_webbb/media/project/lesson-english.webp" alt={t.englishAlt} width="597" height="377" loading="lazy" decoding="async" /><figcaption>{t.english}</figcaption></figure>
        <figure className="lesson-game"><img src="/Uiren_webbb/media/project/lesson-game.webp" alt={t.gameAlt} width="597" height="322" loading="lazy" decoding="async" /><figcaption>{t.game}</figcaption></figure>
        <figure className="lesson-maths"><img src="/Uiren_webbb/media/project/lesson-maths.webp" alt={t.mathsAlt} width="1160" height="640" loading="lazy" decoding="async" /><figcaption>{t.maths}</figcaption></figure>
      </div>
      <p className="privacy-note">{t.privacy}</p>
    </div>
  </section>;
}
