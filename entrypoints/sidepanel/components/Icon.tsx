export type IconName = "Job" | "Resumes" | "History" | "Settings" | "Debug" | "Logo";

const PATHS: Record<IconName, string> = {
  Job: "M3 7h18v12H3z M9 7V5h6v2 M3 13h18",
  Resumes: "M6 3h9l4 4v14H6z M14 3v5h5 M9 13h6 M9 17h6",
  History: "M3 12a9 9 0 1 0 3-6.7 M3 4v5h5 M12 7v5l3 2",
  Settings: "M4 6h10 M18 6h2 M4 12h4 M12 12h8 M4 18h12 M20 18h0 M16 4v4 M10 10v4 M18 16v4",
  Debug: "M9 9h6v8a3 3 0 0 1-6 0z M9 5l1.5 2 M15 5l-1.5 2 M5 11h4 M15 11h4 M5 17h4 M15 17h4",
  Logo: "M5 4h9l5 5v11H5z M14 4v5h5 M8 14l2.5 2.5L16 11",
};

// Decorative only: every icon sits next to its text label.
export function Icon({ name }: { name: IconName }) {
  return (
    <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  );
}
