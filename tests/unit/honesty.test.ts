import { describe, expect, it } from "vitest";
import { guard } from "../../src/honesty";
import { TailorReplySchema, type TailorReply } from "../../src/model";
import {
  makeFullResume,
  makeJob,
  makeProfile,
  makeResume,
  makeTailorReply,
} from "../helpers/factories";

const base = makeResume();
// Lisbon is the base city; a job in Lisbon keeps the city unchanged unless a test says otherwise.
const ctx = {
  job: makeJob({ title: "Backend Developer", location: "Lisbon, Portugal" }),
  profile: makeProfile({ willingCities: ["Berlin", "Lisbon"], openToRelocation: false }),
};

function run(overrides: Partial<TailorReply>, context = ctx) {
  return guard(base, makeTailorReply(base, overrides), context);
}

function firstExperience(reply: TailorReply) {
  const entry = reply.experience[0];
  if (!entry) throw new Error("no experience");
  return entry;
}

describe("guard: a faithful reply", () => {
  it("returns the base resume with no flags and no reverts", () => {
    const result = guard(base, makeTailorReply(base), ctx);
    expect(result.resume).toEqual(base);
    expect(result.flags).toEqual([]);
    expect(result.reverts).toEqual([]);
  });

  it("keeps the tailor's wording, bullet order and skill order", () => {
    const reply = makeTailorReply(base);
    const entry = firstExperience(reply);
    const result = run({
      summary: "Backend developer who ships reliable APIs.",
      experience: [
        {
          ...entry,
          bullets: [...entry.bullets]
            .reverse()
            .map((b, i) => (i === 0 ? { ...b, text: "Mentored 3 junior developers." } : b)),
        },
        ...reply.experience.slice(1),
      ],
      skills: [...reply.skills].reverse(),
    });
    expect(result.resume.summary).toBe("Backend developer who ships reliable APIs.");
    expect(result.resume.experience[0]?.bullets.map((b) => b.id)).toEqual([
      "b-northwind-3",
      "b-northwind-2",
      "b-northwind-1",
    ]);
    expect(result.resume.experience[0]?.bullets[0]?.text).toBe("Mentored 3 junior developers.");
    expect(result.resume.skills[0]).toBe("REST APIs");
    expect(result.reverts).toEqual([]);
  });
});

describe("guard: rule 2, no invented history", () => {
  // The client parses every reply with TailorReplySchema, which drops fields it doesn't know.
  function parsedDishonest(extra: object): TailorReply {
    const reply = makeTailorReply(base);
    const entry = firstExperience(reply);
    return TailorReplySchema.parse({
      ...reply,
      education: [
        {
          id: "edu-porto",
          school: "MIT",
          degree: "PhD Computer Science",
          start: "2010",
          end: "2014",
        },
      ],
      experience: [
        {
          ...entry,
          employer: "Globex",
          title: "CTO",
          start: "2015-01",
          end: "2020-01",
          ...extra,
        },
        ...reply.experience.slice(1),
      ],
    });
  }

  it("has nowhere to carry a changed employer, title, dates or education", () => {
    const result = guard(base, parsedDishonest({}), ctx);
    expect(result.resume.experience[0]).toMatchObject({
      employer: "Northwind Logistics",
      title: "Senior Backend Developer",
      start: "2021-03",
      end: "Present",
    });
    expect(result.resume.education).toEqual(base.education);
    expect(result.reverts).toEqual([]);
  });

  it("drops an invented experience entry", () => {
    const reply = makeTailorReply(base);
    const result = run({
      experience: [...reply.experience, { id: "exp-fake", bullets: [] }],
    });
    expect(result.resume.experience.map((e) => e.employer)).toEqual([
      "Northwind Logistics",
      "Brightside Software",
    ]);
    expect(result.reverts).toContain(
      "Dropped an experience entry that is not in your resume: exp-fake",
    );
  });
  it("restores an experience entry the reply left out, and keeps the base order", () => {
    const reply = makeTailorReply(base);
    const result = run({ experience: [...reply.experience].reverse().slice(0, 1) });
    expect(result.resume.experience.map((e) => e.id)).toEqual(["exp-northwind", "exp-brightside"]);
    expect(result.resume.experience[0]?.bullets).toEqual(base.experience[0]?.bullets);
    expect(result.reverts).toContain("Restored Northwind Logistics, which the tailor left out");
  });

  it("always uses the base contact details", () => {
    expect(run({}).resume.contact).toEqual(base.contact);
  });
});

describe("guard: decision 1, every base bullet survives", () => {
  it("puts a bullet the reply left out back, in base wording, at the end of its entry", () => {
    const reply = makeTailorReply(base);
    const entry = firstExperience(reply);
    const result = run({
      experience: [{ ...entry, bullets: entry.bullets.slice(1) }, ...reply.experience.slice(1)],
    });
    const bullets = result.resume.experience[0]?.bullets ?? [];
    expect(bullets).toHaveLength(3);
    expect(bullets[2]).toEqual(base.experience[0]?.bullets[0]);
    expect(result.reverts.some((r) => r.startsWith("Restored a bullet the tailor left out"))).toBe(
      true,
    );
  });

  it("drops a bullet with an unknown or repeated sourceId", () => {
    const reply = makeTailorReply(base);
    const entry = firstExperience(reply);
    const result = run({
      experience: [
        {
          ...entry,
          bullets: [
            ...entry.bullets,
            { sourceId: "b-made-up", text: "Invented achievement." },
            { sourceId: "b-northwind-1", text: "Repeated bullet." },
            { sourceId: "b-brightside-1", text: "Moved from another job." },
          ],
        },
        ...reply.experience.slice(1),
      ],
    });
    const bullets = result.resume.experience[0]?.bullets ?? [];
    expect(bullets).toHaveLength(base.experience[0]?.bullets.length ?? -1);
    expect(bullets.map((b) => b.text)).not.toContain("Invented achievement.");
    expect(bullets.map((b) => b.text)).not.toContain("Repeated bullet.");
    expect(result.reverts.filter((r) => r.startsWith("Dropped a bullet"))).toHaveLength(3);
  });

  it("gives each entry exactly as many bullets as its base", () => {
    const result = run({ experience: [] });
    expect(result.resume.experience.map((e) => e.bullets.length)).toEqual(
      base.experience.map((e) => e.bullets.length),
    );
  });
});

describe("guard: rule 3, no invented numbers", () => {
  it("reverts a bullet that adds a number", () => {
    const reply = makeTailorReply(base);
    const entry = firstExperience(reply);
    const result = run({
      experience: [
        {
          ...entry,
          bullets: entry.bullets.map((b, i) =>
            i === 0 ? { ...b, text: "Built APIs that cut costs by 75%." } : b,
          ),
        },
        ...reply.experience.slice(1),
      ],
    });
    expect(result.resume.experience[0]?.bullets[0]?.text).toBe(
      base.experience[0]?.bullets[0]?.text,
    );
    expect(result.reverts.some((r) => r.startsWith("Reverted a bullet that added a number"))).toBe(
      true,
    );
  });

  for (const text of ["Saved $7M a year.", "Led a team of 12.", "Grew revenue 40.5% each year."]) {
    it(`reverts "${text}" in a bullet and in the summary`, () => {
      const reply = makeTailorReply(base);
      const entry = firstExperience(reply);
      const result = run({
        summary: text,
        experience: [
          { ...entry, bullets: entry.bullets.map((b, i) => (i === 1 ? { ...b, text } : b)) },
          ...reply.experience.slice(1),
        ],
      });
      expect(result.resume.summary).toBe(base.summary);
      expect(result.resume.experience[0]?.bullets[1]?.text).toBe(
        base.experience[0]?.bullets[1]?.text,
      );
    });
  }

  it("does not let digits from the phone number or the LinkedIn url license a number", () => {
    const reply = makeTailorReply(base);
    const entry = firstExperience(reply);
    const result = run({
      summary: "Served 351 customers.",
      experience: [
        {
          ...entry,
          bullets: entry.bullets.map((b, i) =>
            i === 0 ? { ...b, text: "Grew traffic 555%." } : b,
          ),
        },
        ...reply.experience.slice(1),
      ],
    });
    expect(result.resume.summary).toBe(base.summary);
    expect(result.resume.experience[0]?.bullets[0]?.text).toBe(
      base.experience[0]?.bullets[0]?.text,
    );
  });

  it("allows numbers that are in the base, and 1,000 equals 1000", () => {
    const withThousand = makeResume({
      experience: [
        {
          id: "e1",
          employer: "Acme",
          title: "Dev",
          start: "2020",
          end: "Present",
          bullets: [{ id: "b1", text: "Handled 1000 requests per second." }],
        },
      ],
      summary: "Handles 1000 requests.",
    });
    const reply = makeTailorReply(withThousand, {
      summary: "Handles 1,000 requests and 2020 deadlines.",
    });
    const entry = reply.experience[0];
    if (!entry) throw new Error("no experience");
    reply.experience = [
      { ...entry, bullets: [{ sourceId: "b1", text: "Handled 1,000 requests per second." }] },
    ];
    const result = guard(withThousand, reply, ctx);
    expect(result.resume.summary).toBe("Handles 1,000 requests and 2020 deadlines.");
    expect(result.resume.experience[0]?.bullets[0]?.text).toBe(
      "Handled 1,000 requests per second.",
    );
    expect(result.reverts).toEqual([]);
  });

  it("allows a number from the job title in the headline, but not another one", () => {
    const l5 = { ...ctx, job: makeJob({ title: "Backend Engineer L5", location: "Lisbon" }) };
    expect(run({ headline: "Backend Engineer L5" }, l5).resume.headline).toBe(
      "Backend Engineer L5",
    );

    const other = run({ headline: "Backend Engineer L99" }, l5);
    expect(other.resume.headline).toBe(base.headline);
    expect(other.reverts.some((r) => r.startsWith("Kept your headline"))).toBe(true);
  });

  it("drops an added skill that carries a new number", () => {
    const result = run({
      skills: [...makeTailorReply(base).skills, { name: "MySQL 9", closeTo: "MySQL" }],
    });
    expect(result.resume.skills).toEqual(base.skills);
    expect(result.flags).toEqual([]);
  });
});

describe("guard: rule 4, close skills with approval", () => {
  const skills = makeTailorReply(base).skills;

  it("flags an added skill that names a skill from the base", () => {
    const result = run({ skills: [{ name: "PostgreSQL", closeTo: "mysql" }, ...skills] });
    expect(result.resume.skills[0]).toBe("PostgreSQL");
    expect(result.flags).toEqual([
      { id: "skill-0-postgresql", skill: "PostgreSQL", closeTo: "MySQL", status: "pending" },
    ]);
  });

  it("gives every flag its own id, even when two names reduce to the same slug", () => {
    const result = run({
      skills: [
        ...skills,
        { name: "Foo++", closeTo: "Python" },
        { name: "Foo#", closeTo: "Python" },
      ],
    });
    const ids = result.flags.map((f) => f.id);
    expect(ids).toHaveLength(2);
    expect(new Set(ids).size).toBe(2);
  });

  it("drops an added skill whose family differs from the skill it names", () => {
    const result = run({
      skills: [
        ...skills,
        { name: "HTML", closeTo: "TypeScript" },
        { name: "Airflow", closeTo: "Python" },
        { name: "Redis", closeTo: "MySQL" },
      ],
    });
    expect(result.resume.skills).toEqual(base.skills);
    expect(result.flags).toEqual([]);
    expect(result.reverts).toEqual([
      "Dropped the skill HTML: it is not close to TypeScript",
      "Dropped the skill Airflow: it is not close to Python",
      "Dropped the skill Redis: it is not close to MySQL",
    ]);
  });

  it("still flags a skill the table does not know, for the user to decide", () => {
    const result = run({ skills: [...skills, { name: "Foo", closeTo: "MySQL" }] });
    expect(result.flags.map((f) => f.skill)).toEqual(["Foo"]);
  });

  it("drops an added skill with no closeTo or a closeTo that is not a base skill", () => {
    const result = run({
      skills: [...skills, { name: "Kubernetes", closeTo: null }, { name: "Go", closeTo: "Rust" }],
    });
    expect(result.resume.skills).toEqual(base.skills);
    expect(result.flags).toEqual([]);
    expect(result.reverts).toContain(
      "Dropped the skill Kubernetes: it is not close to a skill you have",
    );
    expect(result.reverts).toContain("Dropped the skill Go: it is not close to a skill you have");
  });

  it("does not flag a base skill written in another case, and flags a skill once", () => {
    const result = run({
      skills: [
        { name: "typescript", closeTo: null },
        { name: "PostgreSQL", closeTo: "MySQL" },
        { name: "postgresql", closeTo: "MySQL" },
      ],
    });
    expect(result.resume.skills.slice(0, 2)).toEqual(["TypeScript", "PostgreSQL"]);
    expect(result.resume.skills).toHaveLength(base.skills.length + 1);
    expect(result.flags).toHaveLength(1);
  });

  it("keeps every base skill, appending the ones the reply left out", () => {
    const result = run({ skills: [{ name: "Docker", closeTo: null }] });
    expect(result.resume.skills).toEqual([
      "Docker",
      "TypeScript",
      "Node.js",
      "Python",
      "MySQL",
      "REST APIs",
    ]);
  });
});

describe("guard: rules 5 and 6, city and headline", () => {
  it("overrides the tailor's city with the city rule and records the attempt", () => {
    const berlin = { ...ctx, job: makeJob({ location: "Berlin, Germany" }) };
    expect(run({ city: "Berlin" }, berlin).resume.city).toBe("Berlin");

    const munich = {
      job: makeJob({ location: "Munich, Germany" }),
      profile: makeProfile({ willingCities: ["Berlin"], openToRelocation: true }),
    };
    const result = run({ city: "Munich" }, munich);
    expect(result.resume.city).toBe("Lisbon · Open to relocation");
    expect(result.reverts).toContain(
      "Kept the city Lisbon · Open to relocation: the tailor wanted Munich",
    );
  });

  it("lets the headline change to the job title", () => {
    const job = { ...ctx, job: makeJob({ title: "Platform Engineer", location: "Lisbon" }) };
    expect(run({ headline: "Platform Engineer" }, job).resume.headline).toBe("Platform Engineer");
  });
});

describe("guard: projects, certifications and languages", () => {
  const full = makeFullResume();
  const guardFull = (overrides: Partial<TailorReply>) =>
    guard(full, makeTailorReply(full, overrides), ctx);
  const route = () => {
    const entry = makeTailorReply(full).projects[0];
    if (!entry) throw new Error("no project");
    return entry;
  };

  it("returns the full resume unchanged for a faithful reply", () => {
    const result = guard(full, makeTailorReply(full), ctx);
    expect(result.resume).toEqual(full);
    expect(result.reverts).toEqual([]);
  });

  it("keeps a reworded and reordered project bullet", () => {
    const entry = route();
    const result = guardFull({
      projects: [
        {
          ...entry,
          bullets: [...entry.bullets]
            .reverse()
            .map((b, i) => (i === 0 ? { ...b, text: "Cached routes in PostgreSQL." } : b)),
        },
        ...makeTailorReply(full).projects.slice(1),
      ],
    });
    const project = result.resume.projects[0];
    expect(project?.bullets.map((b) => b.id)).toEqual(["b-route-2", "b-route-1"]);
    expect(project?.bullets[0]?.text).toBe("Cached routes in PostgreSQL.");
    expect(result.reverts).toEqual([]);
  });

  it("reverts a project bullet that adds a number", () => {
    const entry = route();
    const result = guardFull({
      projects: [
        {
          ...entry,
          bullets: entry.bullets.map((b, i) =>
            i === 1 ? { ...b, text: "Made routes 9 times faster." } : b,
          ),
        },
        ...makeTailorReply(full).projects.slice(1),
      ],
    });
    expect(result.resume.projects[0]?.bullets[1]?.text).toBe(full.projects[0]?.bullets[1]?.text);
    expect(result.reverts.some((r) => r.startsWith("Reverted a bullet that added a number"))).toBe(
      true,
    );
  });

  it("drops an unknown project and an unknown or repeated bullet, and puts back a left-out bullet", () => {
    const entry = route();
    const [, second] = makeTailorReply(full).projects;
    if (!second) throw new Error("no second project");
    const result = guardFull({
      projects: [
        {
          ...entry,
          bullets: [
            { sourceId: "b-route-1", text: "One." },
            { sourceId: "b-route-1", text: "Again." },
            { sourceId: "b-made-up", text: "Invented." },
          ],
        },
        { id: "proj-made-up", bullets: [] },
      ],
    });
    expect(result.resume.projects.map((p) => p.id)).toEqual([
      "proj-route-planner",
      "proj-invoice-bot",
    ]);
    expect(result.resume.projects[0]?.bullets.map((b) => b.id)).toEqual(["b-route-1", "b-route-2"]);
    expect(result.resume.projects[1]).toEqual(full.projects[1]);
    expect(result.reverts).toContain("Dropped a project that is not in your resume: proj-made-up");
    expect(result.reverts).toContain("Restored Invoice Bot, which the tailor left out");
    expect(result.reverts.filter((r) => r.startsWith("Dropped a bullet"))).toHaveLength(2);
  });

  it("ignores a reply that renames a project, changes its link or invents certifications and languages", () => {
    const reply = TailorReplySchema.parse({
      ...makeTailorReply(full),
      projects: makeTailorReply(full).projects.map((p) => ({
        ...p,
        name: "Hacked",
        link: "https://evil.example",
      })),
      certifications: [{ id: "cert-x", name: "Nobel Prize", issuer: "Sweden", date: "2024" }],
      languages: [{ id: "lang-x", name: "Klingon", level: "Native" }],
    });
    const result = guard(full, reply, ctx);
    expect(result.resume.projects.map((p) => [p.name, p.link])).toEqual(
      full.projects.map((p) => [p.name, p.link]),
    );
    expect(result.resume.certifications).toEqual(full.certifications);
    expect(result.resume.languages).toEqual(full.languages);
    expect(result.reverts).toEqual([]);
  });

  it("allows a number that only a certification date or a project name carries, and not an invented one", () => {
    const entry = route();
    const withBase = (text: string) =>
      guardFull({
        projects: [
          { ...entry, bullets: [{ sourceId: "b-route-1", text }, ...entry.bullets.slice(1)] },
          ...makeTailorReply(full).projects.slice(1),
        ],
      }).resume.projects[0]?.bullets[0]?.text;
    expect(withBase("Certified in 2023 and built the planner.")).toBe(
      "Certified in 2023 and built the planner.",
    );
    expect(withBase("Built it in 2031.")).toBe(full.projects[0]?.bullets[0]?.text);
  });

  it("allows a number that only a project name, a certification name or issuer, or a language level carries", () => {
    const numbered = makeFullResume({
      projects: [
        {
          id: "p1",
          name: "Planner 2",
          link: "",
          bullets: [{ id: "b1", text: "Built a planner." }],
        },
      ],
      certifications: [{ id: "c1", name: "Cloud 9 Pro", issuer: "Org 4", date: "" }],
      languages: [{ id: "l1", name: "Spanish", level: "C1" }],
    });
    const rewrite = (text: string) =>
      guard(
        numbered,
        makeTailorReply(numbered, {
          projects: [{ id: "p1", bullets: [{ sourceId: "b1", text }] }],
        }),
        ctx,
      ).resume.projects[0]?.bullets[0]?.text;
    for (const number of ["2", "9", "4", "1"]) {
      const text = `Built a planner for ${number} users.`;
      expect(rewrite(text)).toBe(text);
    }
    expect(rewrite("Built a planner for 5 users.")).toBe("Built a planner.");
  });

  it("does not license a number from a project link", () => {
    const linked = makeFullResume({
      projects: [
        {
          id: "p1",
          name: "Planner",
          link: "https://example.com/planner-77",
          bullets: [{ id: "b1", text: "Built a planner." }],
        },
      ],
    });
    const reply = makeTailorReply(linked, {
      projects: [
        { id: "p1", bullets: [{ sourceId: "b1", text: "Built a planner used by 77 teams." }] },
      ],
    });
    expect(guard(linked, reply, ctx).resume.projects[0]?.bullets[0]?.text).toBe("Built a planner.");
  });
});
