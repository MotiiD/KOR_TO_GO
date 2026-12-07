import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { JobPostingSchema } from "../../src/model";
import { pickBaseResume } from "../../src/pick";
import { makeFrontendResume, makeFullResume, makeJob, makeResume } from "../helpers/factories";

const backend = makeResume({ id: "backend", label: "Backend" });
const frontend = makeFrontendResume();

function jobFixture(name: string) {
  const text = readFileSync(path.resolve("tests", "fixtures", "jobs", name), "utf8");
  return JobPostingSchema.parse(JSON.parse(text));
}

describe("pickBaseResume", () => {
  it("picks the backend resume for a backend job and names matching skills", () => {
    const pick = pickBaseResume(jobFixture("backend-developer-berlin.json"), [frontend, backend]);
    expect(pick?.resumeId).toBe("backend");
    expect(pick?.reason).toMatch(
      /^Closest match: \d of your skills appear in the job \(.*TypeScript/,
    );
  });

  it("picks the frontend resume for a frontend job", () => {
    const pick = pickBaseResume(jobFixture("frontend-engineer-remote.json"), [backend, frontend]);
    expect(pick?.resumeId).toBe("resume-frontend");
    expect(pick?.reason).toContain("React");
  });

  it("matches skills as whole words, ignoring case", () => {
    const job = makeJob({
      title: "Dev",
      description: "We use javascript and Node.js daily. ".repeat(10),
    });
    const resume = makeResume({ skills: ["Java", "node.js"] });
    const pick = pickBaseResume(job, [resume]);
    expect(pick?.reason).toBe("Closest match: 1 of your skills appears in the job (node.js)");
  });

  it("gives ties to the first resume", () => {
    const job = makeJob({ title: "Zebra Keeper", description: "Feeds zebras. ".repeat(20) });
    const first = makeResume({ id: "one", skills: ["Alpha"] });
    const second = makeResume({ id: "two", skills: ["Beta"] });
    expect(pickBaseResume(job, [first, second])?.resumeId).toBe("one");
  });

  it("always picks one resume with a reason when something is shared or nothing is", () => {
    const only = pickBaseResume(
      makeJob({ title: "Zebra Keeper", description: "Feeds zebras. ".repeat(20) }),
      [makeResume({ id: "only", skills: ["Alpha"], headline: "Gardener", experience: [] })],
    );
    expect(only).toEqual({
      resumeId: "only",
      reason: "No clear match, so this is your first resume",
    });

    const words = pickBaseResume(
      makeJob({
        title: "Support",
        description: "Mentored juniors and ran weekly code reviews. ".repeat(5),
      }),
      [makeResume({ skills: ["Alpha"] })],
    );
    expect(words?.reason).toContain("headline and experience share");
  });

  it("returns null without resumes", () => {
    expect(pickBaseResume(makeJob(), [])).toBeNull();
  });

  it("counts project bullets when it compares a resume with a job", () => {
    const withoutProjects = makeResume({
      id: "plain",
      label: "Plain",
      skills: [],
      experience: [],
      headline: "Developer",
    });
    const withProject = makeFullResume({
      id: "projects",
      label: "Projects",
      skills: [],
      experience: [],
      headline: "Developer",
    });
    const job = makeJob({
      title: "Engineer",
      description: "Plan delivery routes with a PostgreSQL cache and an open source planner.",
    });
    expect(pickBaseResume(job, [withoutProjects, withProject])?.resumeId).toBe("projects");
  });
});
