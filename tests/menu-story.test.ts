import { expect, test } from "vitest";
import { examples, milder, siftCounts } from "@/lib/sift";
import { personas } from "@/lib/personas";

test("the sample order stays consistent as Asha filters, doubles and changes the dish", () => {
  expect(examples).toHaveLength(siftCounts.length);
  expect(siftCounts.every((n, i) => n > 0 && (!i || n < siftCounts[i - 1]!))).toBe(true);
  const regular = examples.at(-1)!;
  expect(regular.name).toContain("Kadai Paneer");
  expect(regular.price).toBeLessThan(300);
  expect(regular.spice).toBeGreaterThanOrEqual(4);
  expect(milder.name).toContain("Kadai Paneer (Special)");
  expect(milder.restaurant).toBe(regular.restaurant);
  expect(milder.price).toBe(regular.price);
  expect(milder.spice).toBeLessThan(regular.spice);
  expect(regular.price).toBeLessThanOrEqual(personas.asha.budget);
  expect(2 * milder.price).toBeGreaterThan(personas.asha.budget);
});
