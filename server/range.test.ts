import { expect, it } from "vitest";
import { rangeOf } from "./range.js";

it("the part of a file a Range header asks for", () => {
  expect(rangeOf(undefined, 10)).toBe(null);
  expect(rangeOf("bytes=0-1,4-5", 10)).toBe(null);
  expect(rangeOf("bytes=0-1", 10)).toEqual({ start: 0, end: 1 });
  expect(rangeOf("bytes=4-", 10)).toEqual({ start: 4, end: 9 });
  expect(rangeOf("bytes=-3", 10)).toEqual({ start: 7, end: 9 });
  expect(rangeOf("bytes=0-99", 10)).toEqual({ start: 0, end: 9 });
  expect(rangeOf("bytes=10-", 10)).toBe("bad");
  expect(rangeOf("bytes=0-9", 0)).toBe("bad");
});
