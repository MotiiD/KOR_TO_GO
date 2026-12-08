import { describe, expect, it } from "vitest";
import { filterHistory, NO_FILTER, summarizeHistory } from "../../src/historyView";
import { makeHistoryRecord, makeJob, makeResume } from "../helpers/factories";

const records = [
  makeHistoryRecord({
    url: "https://example.com/a",
    job: makeJob({ company: "Paperlane", title: "Frontend Engineer" }),
    baseResume: makeResume({ label: "Frontend" }),
    score: 85,
    costUsd: 0.004,
    status: "applied",
  }),
  makeHistoryRecord({
    url: "https://example.com/b",
    job: makeJob({ company: "Fjord Analytics", title: "Backend Developer" }),
    baseResume: makeResume({ label: "Backend" }),
    score: 76,
    costUsd: 0.006,
    status: "tailored",
  }),
  makeHistoryRecord({
    url: "https://example.com/c",
    job: makeJob({ company: "Tessera Health", title: "Data Engineer" }),
    baseResume: makeResume({ label: "Backend" }),
    score: 90,
    costUsd: 0.002,
    status: "rejected",
  }),
];

const urls = (list: typeof records) => list.map((r) => r.url.slice(-1));

describe("filterHistory", () => {
  it("returns everything for no filter", () => {
    expect(filterHistory(records, NO_FILTER)).toEqual(records);
  });

  it("matches the company, the job title and the resume name, in any case", () => {
    expect(urls(filterHistory(records, { ...NO_FILTER, query: "PAPERLANE" }))).toEqual(["a"]);
    expect(urls(filterHistory(records, { ...NO_FILTER, query: "developer" }))).toEqual(["b"]);
    expect(urls(filterHistory(records, { ...NO_FILTER, query: "backend" }))).toEqual(["b", "c"]);
  });

  it("needs every word of the query, in any order", () => {
    expect(urls(filterHistory(records, { ...NO_FILTER, query: "engineer  data" }))).toEqual(["c"]);
    expect(filterHistory(records, { ...NO_FILTER, query: "data paperlane" })).toEqual([]);
  });

  it("filters by status, alone or with a query", () => {
    expect(urls(filterHistory(records, { query: "", status: "applied" }))).toEqual(["a"]);
    expect(urls(filterHistory(records, { query: "backend", status: "rejected" }))).toEqual(["c"]);
    expect(filterHistory(records, { query: "paperlane", status: "rejected" })).toEqual([]);
  });
});

describe("summarizeHistory", () => {
  it("counts the jobs, rounds the average score and adds the cost", () => {
    const summary = summarizeHistory(records);
    expect(summary.jobs).toBe(3);
    expect(summary.averageScore).toBe(84);
    expect(summary.totalCostUsd).toBeCloseTo(0.012);
  });

  it("has no average for no jobs", () => {
    expect(summarizeHistory([])).toEqual({ jobs: 0, averageScore: null, totalCostUsd: 0 });
  });
});
