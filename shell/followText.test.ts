import { expect, it } from "vitest";
import { placeOf } from "./followText";

it("the drawing is where the text is, between the marks too", () => {
  const marks = [{ line: 1, y: 0 }, { line: 5, y: 100 }, { line: 7, y: 400 }];
  const end = { line: 11, y: 600 };
  expect([1, 3, 5, 6, 7, 9, 11].map((l) => placeOf(marks, l, end))).toEqual([0, 50, 100, 250, 400, 500, 600]);
  expect(placeOf([{ line: 4, y: 90 }], 2, end)).toBe(0);
  expect(placeOf([], 2, end)).toBe(0);
});
