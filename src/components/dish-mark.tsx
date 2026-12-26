export function DishMark({ type }: { type: string }) {
  const label = type === "veg" ? "Veg" : type === "egg" ? "Contains egg" : "Non-veg";
  return <span className={`mark ${type}`} role="img" aria-label={label} title={label} />;
}
