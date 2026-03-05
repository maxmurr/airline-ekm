import { describe, expect, test } from "bun:test";

describe("example", () => {
  test("math works", () => {
    expect(1 + 1).toBe(2);
  });

  test("strings work", () => {
    expect("hello".toUpperCase()).toBe("HELLO");
  });
});
