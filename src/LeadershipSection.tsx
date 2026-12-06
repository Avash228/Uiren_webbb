import { leadershipContent } from "./leadershipContent";
import { Language } from "./siteContent";
import "./LeadershipSection.css";

export function LeadershipSection({ language }: { language: Language }) {
  const text = leadershipContent[language];
  const pairs = Array.from(
    { length: Math.ceil(text.roles.length / 2) },
    (_, index) => text.roles.slice(index * 2, index * 2 + 2),
  );

  return (
    <section
      className="section leadership-section"
      id="team"
      aria-labelledby="team-heading"
    >
      <div className="wrap">
        <header className="lead-heading">
          <div>
            <p className="lead-kicker">{text.label}</p>
            <h2 id="team-heading">{text.title}</h2>
          </div>
          <p className="lead-intro">{text.intro}</p>
        </header>

        <div className="lead-organization">
          <div className="lead-root">
            <img
              src="/Uiren_webbb/media/project/paper-logo.webp"
              alt=""
              width="90"
              height="80"
              loading="lazy"
              decoding="async"
            />
            <span>ÜIREN</span>
          </div>

          <div className="lead-branches">
            {pairs.map((roles) => (
              <div className="lead-branch-pair" key={roles[0].id}>
                {roles.map((role) => (
                  <article
                    className="lead-branch"
                    key={role.id}
                    aria-labelledby={`team-role-${role.id}`}
                  >
                    <p className="lead-role" lang="en">
                      {role.title}
                    </p>
                    <h3 id={`team-role-${role.id}`}>{role.name}</h3>
                    <p className="lead-description">{role.body}</p>
                  </article>
                ))}
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
