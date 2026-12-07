import type { Resume } from "../../../src/model";
import { DiffText } from "./DiffText";

interface ColumnProps {
  resume: Resume;
  other: Resume;
  side: "base" | "tailored";
}

function Column({ resume, other, side }: ColumnProps) {
  const pair = (mine: string, theirs: string) =>
    side === "base" ? (
      <DiffText base={mine} tailored={theirs} side="base" />
    ) : (
      <DiffText base={theirs} tailored={mine} side="tailored" />
    );

  return (
    <div className="stack">
      <h3>{side === "base" ? "Base" : "Tailored"}</h3>
      <div>
        <strong>{pair(resume.headline, other.headline)}</strong>
      </div>
      <div className="muted">{pair(resume.city, other.city)}</div>
      <p>{pair(resume.summary, other.summary)}</p>
      {resume.experience.map((entry) => {
        const counterpart = other.experience.find((e) => e.id === entry.id);
        return (
          <div key={entry.id}>
            <strong>
              {entry.title}, {entry.employer}
            </strong>
            <ul>
              {entry.bullets.map((bullet) => {
                const match = counterpart?.bullets.find((b) => b.id === bullet.id);
                return <li key={bullet.id}>{pair(bullet.text, match?.text ?? bullet.text)}</li>;
              })}
            </ul>
          </div>
        );
      })}
      {resume.projects.length > 0 && <h3>Projects</h3>}
      {resume.projects.map((project) => {
        const counterpart = other.projects.find((p) => p.id === project.id);
        return (
          <div key={project.id}>
            <strong>{project.name}</strong>
            <ul>
              {project.bullets.map((bullet) => {
                const match = counterpart?.bullets.find((b) => b.id === bullet.id);
                return <li key={bullet.id}>{pair(bullet.text, match?.text ?? bullet.text)}</li>;
              })}
            </ul>
          </div>
        );
      })}
      <div>
        <strong>Skills</strong>
        <div>
          {resume.skills.map((skill, index) => (
            <span key={skill}>
              {index > 0 && ", "}
              {side === "tailored" && !other.skills.includes(skill) ? (
                <ins className="diff">{skill}</ins>
              ) : (
                skill
              )}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

export function ResumeCompare({ base, tailored }: { base: Resume; tailored: Resume }) {
  return (
    <div className="compare">
      <Column resume={base} other={tailored} side="base" />
      <Column resume={tailored} other={base} side="tailored" />
    </div>
  );
}
