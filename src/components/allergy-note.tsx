import { allergenName } from "./api";

export function AllergyNote({ avoid, listed }: { avoid: string[]; listed?: string[] }) {
  if (!avoid.length || !Array.isArray(listed)) return null;
  const conflicts = avoid.filter(item => listed.includes(item));
  return conflicts.length
    ? <small className="conflict">Contains {conflicts.map(allergenName).join(", ")}</small>
    : <small className="allergy">No {avoid.map(allergenName).join(" or ")} listed</small>;
}
