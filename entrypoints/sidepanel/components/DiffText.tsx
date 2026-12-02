import { diffWords } from "diff";

interface DiffTextProps {
  base: string;
  tailored: string;
  side: "base" | "tailored";
}

// Word-level changes: removed words are marked on the base side, added words on the tailored side.
export function DiffText({ base, tailored, side }: DiffTextProps) {
  return (
    <>
      {diffWords(base, tailored).map((part, index) => {
        if (part.added) {
          return side === "tailored" ? (
            <ins key={index} className="diff">
              {part.value}
            </ins>
          ) : null;
        }
        if (part.removed) {
          return side === "base" ? (
            <del key={index} className="diff">
              {part.value}
            </del>
          ) : null;
        }
        return part.value;
      })}
    </>
  );
}
