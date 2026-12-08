// Skills that belong together. A model's "close to" is a claim; this table is the check the code can make on it.
// A skill is in one family only, and the table is short on purpose: a skill it doesn't list is never blocked.
export const FAMILIES: Record<string, string[]> = {
  sqlDatabases: [
    "sql",
    "mysql",
    "postgresql",
    "postgres",
    "mariadb",
    "sqlite",
    "sql server",
    "mssql",
    "oracle",
    "t-sql",
    "pl/sql",
  ],
  nosqlDatabases: ["mongodb", "dynamodb", "cassandra", "couchdb", "redis", "firestore"],
  search: ["elasticsearch", "opensearch", "solr"],
  javascript: [
    "javascript",
    "typescript",
    "node.js",
    "nodejs",
    "deno",
    "bun",
    "express",
    "react",
    "vue",
    "angular",
    "svelte",
    "next.js",
    "nuxt",
    "solid",
    "preact",
  ],
  webMarkup: ["html", "css", "sass", "scss", "less", "tailwind", "tailwind css"],
  jvm: ["java", "kotlin", "scala", "groovy", "spring", "spring boot"],
  dotnet: ["c#", "f#", ".net", "asp.net", "entity framework"],
  python: ["python", "django", "flask", "fastapi"],
  systemsLanguages: ["c", "c++", "rust", "go", "golang", "zig"],
  containers: ["docker", "kubernetes", "podman", "helm", "docker compose"],
  cloud: ["aws", "gcp", "azure", "google cloud"],
  infrastructureAsCode: ["terraform", "pulumi", "ansible", "cloudformation"],
  ci: ["github actions", "gitlab ci", "jenkins", "circleci", "ci/cd"],
  dataPipelines: ["airflow", "dagster", "prefect", "luigi", "dbt"],
  bigData: ["spark", "hadoop", "flink", "hive"],
  messaging: ["kafka", "rabbitmq", "sqs", "pub/sub", "nats"],
  jsTesting: ["jest", "vitest", "mocha", "cypress", "playwright", "testing library"],
  machineLearning: ["tensorflow", "pytorch", "keras", "scikit-learn"],
  apiStyles: ["rest", "rest apis", "graphql", "grpc", "openapi"],
};

const FAMILY_OF = new Map(
  Object.entries(FAMILIES).flatMap(([family, names]) => names.map((name) => [name, family])),
);

function familyOf(skill: string): string | undefined {
  return FAMILY_OF.get(skill.trim().toLowerCase());
}

// True only when the table knows both skills and files them under different families.
export function areUnrelated(a: string, b: string): boolean {
  const first = familyOf(a);
  const second = familyOf(b);
  return first !== undefined && second !== undefined && first !== second;
}
