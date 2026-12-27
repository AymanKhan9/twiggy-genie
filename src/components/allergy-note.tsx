import { readable } from "./api";

export function AllergyNote({ avoid, listed }: { avoid: string[]; listed?: string[] }) {
  if (!avoid.length || !Array.isArray(listed)) return null;
  const conflicts = avoid.filter(item => listed.includes(item));
  return conflicts.length
    ? <small className="conflict">Contains {readable(conflicts.join(", "))}</small>
    : <small className="allergy">No {readable(avoid.join(" or "))} listed</small>;
}
