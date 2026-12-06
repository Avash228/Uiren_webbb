import { useEffect, useRef, useState } from "react";
import { content, Language, STUDENT_URL, TUTOR_URL } from "./siteContent";
import { reviews } from "./siteReviews";
import { LearningOrbit } from "./LearningOrbit";
import { LessonSection } from "./LessonSection";
import { SubjectExplorer } from "./SubjectExplorer";
import { LeadershipSection } from "./LeadershipSection";
import "./SiteRefinements.css";
import {
  GuidedTour,
  useEntrance,
  useReveals,
} from "./SiteExperience";

const navIds = ["about", "subjects", "process", "faq", "footer"];
export function Wordmark() {
  return <span className="wordmark" aria-label="ÜIREN">
    <img src="/Uiren_webbb/media/project/paper-logo.webp" alt="ÜIREN — оригинальный логотип на клетчатой бумаге" width="82" height="73" />
    <span aria-hidden="true">ÜIREN</span>
  </span>;
}
export function Homepage({ language }: { language: Language }) {
  const text = content[language];
  const [menu, setMenu] = useState(false);
  const [tour, setTour] = useState(false);
  const [activeSection, setActiveSection] = useState("");
  const menuButton = useRef<HTMLButtonElement>(null);
  const { intro, skipIntro } = useEntrance(() => {});
  useReveals(language);
  useEffect(() => {
    document.documentElement.lang = text.lang;
    document.title = text.title;
    const description = document.querySelector('meta[name="description"]');
    description?.setAttribute("content", text.description);
    document
      .querySelector('meta[property="og:title"]')
      ?.setAttribute("content", text.title);
    document
      .querySelector('meta[property="og:description"]')
      ?.setAttribute("content", text.description);
    const canonical = `https://avash228.github.io/Uiren_webbb${language === "ru" && window.location.pathname === "/Uiren_webbb/" ? "/" : `/${language}/`}`;
    document
      .querySelector('link[rel="canonical"]')
      ?.setAttribute("href", canonical);
    document
      .querySelector('meta[property="og:url"]')
      ?.setAttribute("content", canonical);
  }, [language, text]);
  useEffect(() => {
    if (!("IntersectionObserver" in window)) return;
    const observer = new IntersectionObserver(
      (entries) =>
        entries.forEach((entry) => {
          if (entry.isIntersecting) setActiveSection(entry.target.id);
        }),
      { rootMargin: "-18% 0px -58% 0px" },
    );
    navIds.forEach((id) => {
      const el = document.getElementById(id);
      if (el) observer.observe(el);
    });
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    if (!menu) return;
    const close = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMenu(false);
        menuButton.current?.focus();
      }
    };
    document.addEventListener("keydown", close);
    return () => document.removeEventListener("keydown", close);
  }, [menu]);
  const scrollTo = (id: string) => {
    setMenu(false);
    document
      .getElementById(id)
      ?.scrollIntoView({
        behavior: window.matchMedia?.("(prefers-reduced-motion: reduce)")
          ?.matches
          ? "auto"
          : "smooth",
      });
  };
  const startTour = () => {
    setMenu(false);
    setTour(true);
  };
  const external = { target: "_blank", rel: "noopener noreferrer" };
  return (
    <>
      <div id="site-content" className={`site ${intro ? "intro-active" : ""}`}>
        <a
          className="skip-link"
          href="#main"
          onClick={(event) => {
            event.preventDefault();
            document.getElementById("main")?.focus();
          }}
        >
          {text.skipContent}
        </a>
        <header className="site-header">
          <div className="header-inner wrap">
            <a
              className="brand"
              data-entrance="logo"
              href={language === "ru" ? "/" : `/${language}/`}
              onClick={(event) => {
                event.preventDefault();
                scrollTo("intro");
              }}
            >
              <Wordmark />
            </a>
            <nav className="desktop-nav" aria-label={text.menu}>
              {text.nav.slice(0, 4).map((item, i) => (
                <a
                  key={item}
                  href={`#${navIds[i]}`}
                  className={activeSection === navIds[i] ? "active" : ""}
                  onClick={(event) => {
                    event.preventDefault();
                    scrollTo(navIds[i]);
                  }}
                >
                  {item}
                </a>
              ))}
            </nav>
            <div className="header-actions">
              <label className="language-select">
                <span className="sr-only">{text.label}</span>
                <select
                  aria-label="Language / Язык / Тіл"
                  value={language}
                  onChange={(event) => {
                    window.location.href = `/Uiren_webbb/${event.target.value}/`;
                  }}
                >
                  <option value="kz">KZ</option>
                  <option value="ru">RU</option>
                  <option value="en">EN</option>
                </select>
              </label>
              <button
                className="tour-trigger"
                onClick={startTour}
                aria-label={text.tour}
                title={text.tour}
              >
                ?
              </button>
              <button
                className={`menu-toggle ${menu ? "open" : ""}`}
                ref={menuButton}
                aria-label={menu ? text.close : text.menu}
                aria-expanded={menu}
                aria-controls="mobile-navigation"
                onClick={() => setMenu(!menu)}
              >
                <span />
                <span />
              </button>
            </div>
          </div>
          {menu && (
            <nav
              className="mobile-nav wrap"
              id="mobile-navigation"
              aria-label={text.menu}
            >
              {text.nav.map((item, i) => (
                <a
                  key={item}
                  href={`#${navIds[i]}`}
                  onClick={(event) => {
                    event.preventDefault();
                    scrollTo(navIds[i]);
                  }}
                >
                  <span>0{i + 1}</span>
                  {item}
                  <span aria-hidden="true">↗</span>
                </a>
              ))}
              <button onClick={startTour}>
                <span>?</span>
                {text.tour}
                <span aria-hidden="true">↗</span>
              </button>
            </nav>
          )}
        </header>
        <main id="main" tabIndex={-1}>
          <section className="hero" id="intro" aria-labelledby="hero-heading">
            
            
            <div className="wrap hero-layout">
              <div className="hero-copy">
                <p className="eyebrow">
                  
                  {text.eyebrow}
                </p>
                <h1 id="hero-heading">
                  {text.headline.map((line, i) => (
                    <span key={line} className={i === 2 ? "accent-text" : ""}>
                      {line}
                      {i < 2 ? " " : ""}
                    </span>
                  ))}
                </h1>
                <p className="hero-description">{text.description}</p>
                <div className="hero-buttons" data-entrance="actions">
                  <a
                    id="student-apply"
                    className="btn primary"
                    href={STUDENT_URL}
                    {...external}
                  >
                    {text.student}
                    <span aria-hidden="true">↗</span>
                  </a>
                  <a className="btn secondary" href={TUTOR_URL} {...external}>
                    {text.volunteer}
                    <span aria-hidden="true">↗</span>
                  </a>
                </div>
                <p className="hero-note">
                  
                  {text.free}
                </p>
              </div>
              <LearningOrbit language={language} />
            </div>
            <div className="hero-bottom wrap">
              <button
                className="explore-link"
                onClick={() => scrollTo("about")}
              >
                <span aria-hidden="true">↓</span>
                {text.explore}
              </button>
              <div className="hero-tags">
                {text.visualTags.map((tag) => (
                  <span key={tag}>{tag}</span>
                ))}
              </div>
            </div>
          </section>
          <div className="facts-strip">
            <div className="wrap facts-inner">
              {[0, 2, 4].map((index, i) => (
                <div key={index}>
                  <strong>{text.formats[index]}</strong>
                  <span>{text.formats[index + 1]}</span>
                </div>
              ))}
            </div>
          </div>
          <section
            className="section about-section wrap"
            id="about"
            aria-labelledby="about-heading"
          >
            <div className="section-heading" data-reveal>
              <p className="eyebrow">{text.aboutLabel}</p>
              <h2 id="about-heading">{text.aboutTitle}</h2>
              <p>{text.aboutText}</p>
            </div>
            <div className="about-panels" data-reveal>
              <article className="mission-panel">
                <h3>{text.mission}</h3>
                <p>{text.missionText}</p>
                
              </article>
              <article className="vision-panel">
                <h3>{text.vision}</h3>
                <p>{text.visionText}</p>
              </article>
            </div>
            <div className="values-grid">
              {text.values.map(([title, body], i) => (
                <article
                  key={title}
                  data-reveal
                  style={
                    { "--reveal-delay": `${i * 100}ms` } as React.CSSProperties
                  }
                >
                  <h3>{title}</h3>
                  <p>{body}</p>
                </article>
              ))}
            </div>
          </section>
          <LessonSection language={language} />
          <SubjectExplorer language={language} />
          <section
            className="section process-section wrap"
            id="process"
            aria-labelledby="process-heading"
          >
            <div className="section-heading" data-reveal>
              <p className="eyebrow">{text.processLabel}</p>
              <h2 id="process-heading">{text.processTitle}</h2>
            </div>
            <div className="steps-grid">
              {text.steps.map(([title, body], i) => (
                <article
                  key={title}
                  data-reveal
                  style={
                    { "--reveal-delay": `${i * 140}ms` } as React.CSSProperties
                  }
                >
                  <div className="step-top">
                    <span>0{i + 1}</span>
                  </div>
                  <h3>{title}</h3>
                  <p>{body}</p>
                </article>
              ))}
            </div>
          </section>
          <LeadershipSection language={language} />
          <section
            className="volunteer-section"
            id="volunteer"
            aria-labelledby="volunteer-heading"
          >
            <div className="wrap volunteer-inner">
              <div data-reveal>
                <p className="eyebrow">{text.volunteerLabel}</p>
                <h2 id="volunteer-heading">{text.volunteerTitle}</h2>
                <p>{text.volunteerText}</p>
                <a className="btn white-button" href={TUTOR_URL} {...external}>
                  {text.volunteer}
                  <span aria-hidden="true">↗</span>
                </a>
                <p className="volunteer-note">{text.volunteerNote}</p>
              </div>
              <div className="volunteer-art" aria-hidden="true">
                <p>{language === "ru" ? "Понять.\nПоддержать.\nНаучить." : language === "kz" ? "Түсіну.\nҚолдау.\nҮйрету." : "Understand.\nEncourage.\nTeach."}</p>
              </div>
            </div>
          </section>
          <section
            className="section reviews-section wrap"
            id="reviews"
            aria-labelledby="reviews-heading"
          >
            <div className="section-heading" data-reveal>
              <p className="eyebrow">{text.reviewsLabel}</p>
              <h2 id="reviews-heading">{text.reviewsTitle}</h2>
              <p>{text.reviewsText}</p>
            </div>
            <div className="reviews-grid">
              {reviews[language].map((review, i) => (
                <figure
                  key={review}
                  data-reveal
                  style={
                    { "--reveal-delay": `${i * 100}ms` } as React.CSSProperties
                  }
                >
                  <div className="review-top">
                    <span>{i === 2 ? (language === "ru" ? "История Казахстана" : language === "kz" ? "Қазақстан тарихы" : "History of Kazakhstan") : text.subjects[[1, 0, 2][i]]}</span>
                    <span aria-hidden="true">“</span>
                  </div>
                  <blockquote>{review}</blockquote>
                  <figcaption>
                    {text.parent}
                  </figcaption>
                </figure>
              ))}
            </div>
          </section>
          <section
            className="section faq-section"
            id="faq"
            aria-labelledby="faq-heading"
          >
            <div className="wrap faq-layout">
              <div className="section-heading" data-reveal>
                <p className="eyebrow">{text.faqLabel}</p>
                <h2 id="faq-heading">{text.faqTitle}</h2>
                <a className="text-link" href="mailto:bekae07@gmail.com">
                  {text.contactsTitle}
                  <span aria-hidden="true">↗</span>
                </a>
              </div>
              <div className="faq-list">
                {text.faq.map(([question, answer], i) => (
                  <details key={question}>
                    <summary>
                      <span className="faq-number">0{i + 1}</span>
                      <h3>{question}</h3>
                      <span className="faq-plus" aria-hidden="true">
                        +
                      </span>
                    </summary>
                    <p>{answer}</p>
                  </details>
                ))}
              </div>
            </div>
          </section>
          <section
            className="section contacts-section wrap"
            id="footer"
            aria-labelledby="contacts-heading"
          >
            <div className="section-heading" data-reveal>
              <p className="eyebrow">{text.contactsLabel}</p>
              <h2 id="contacts-heading">{text.contactsTitle}</h2>
              <p>{text.contactsText}</p>
            </div>
            <div className="contact-grid">
              <a href="https://wa.me/77471507105" {...external}>
                <span>WhatsApp · {language === "en" ? "Dameli" : "Дамели"}</span>
                <strong>+7 747 150 7105</strong>
                <i aria-hidden="true">↗</i>
              </a>
              <a href="https://wa.me/77015266695" {...external}>
                <span>WhatsApp · {language === "en" ? "Elnara" : "Елнара"}</span>
                <strong>+7 701 526 6695</strong>
                <i aria-hidden="true">↗</i>
              </a>
              <a href="mailto:bekae07@gmail.com">
                <span>{text.email}</span>
                <strong>bekae07@gmail.com</strong>
                <i aria-hidden="true">↗</i>
              </a>
              <a href="https://www.instagram.com/u1ren.kz/" {...external}>
                <span>Instagram</span>
                <strong>@u1ren.kz</strong>
                <i aria-hidden="true">↗</i>
              </a>
            </div>
          </section>
        </main>
        <footer className="site-footer wrap">
          <div className="footer-brand">
            <Wordmark />
            <p>{text.footer}</p>
          </div>
          <div className="footer-meta">
            <span>© {new Date().getFullYear()} Үйрен</span>
            <span>{text.nonprofit}</span>
            <a className="credits-link" href="/Uiren_webbb/image-credits.html">{language === "ru" ? "Источники изображений" : language === "kz" ? "Сурет дереккөздері" : "Image credits"}</a>
            <nav
              className="footer-languages"
              aria-label="Language / Язык / Тіл"
            >
              <a href="/Uiren_webbb/kz/" lang="kk" hrefLang="kk">
                Қазақша
              </a>
              <a href="/Uiren_webbb/ru/" lang="ru" hrefLang="ru">
                Русский
              </a>
              <a href="/Uiren_webbb/en/" lang="en" hrefLang="en">
                English
              </a>
            </nav>
          </div>
          <button onClick={startTour}>
            {text.tour}
            <span aria-hidden="true">↗</span>
          </button>
          <button
            className="back-top"
            onClick={() => scrollTo("intro")}
            aria-label={text.top}
          >
            ↑
          </button>
        </footer>
        {intro && (
          <div className="intro-controls">
            <span>
              {text.introLabel}
              <span className="intro-dots">...</span>
            </span>
            <button onClick={skipIntro}>
              {text.skipIntro}
              <span aria-hidden="true">↗</span>
            </button>
          </div>
        )}
      </div>
      {tour && !intro && (
        <GuidedTour text={text} onClose={() => setTour(false)} />
      )}
    </>
  );
}
