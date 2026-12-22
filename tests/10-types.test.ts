import { expect, test, describe, it } from "vitest";
import { FakeCabidela } from "./lib/fake-cabidela";

let schema = {
  type: "object",
  properties: {
    string: {
      type: "string",
      minLength: 1,
      maxLength: 20,
    },
    number: {
      type: "number",
      minimum: 0,
      maximum: 20,
    },
    null: {
      type: "null",
    },
  },
};

const validator = new FakeCabidela(schema);

describe("types", () => {
  it("string is string", () => {
    expect(() => validator.validate({ string: "valid string" })).not.toThrowError();
  });
  it("string is number", () => {
    expect(() => validator.validate({ string: 10 })).toThrowError();
  });
  it("string is object", () => {
    expect(() => validator.validate({ string: {} })).toThrowError();
  });
  it("string is array", () => {
    expect(() => validator.validate({ string: {} })).toThrowError();
  });
  it("null is null", () => {
    expect(() => validator.validate({ null: null })).not.toThrowError();
  });
  it("null is false", () => {
    expect(() => validator.validate({ null: false })).toThrowError();
  });
  it("null is 0", () => {
    expect(() => validator.validate({ null: 0 })).toThrowError();
  });
  it(`null is ""`, () => {
    expect(() => validator.validate({ null: "" })).toThrowError();
  });
});

describe("array without items", () => {
  const validator = new FakeCabidela({ type: "object", properties: { a: { type: "array" } }, required: ["a"] });

  it("allows any items", () => {
    expect(() => validator.validate({ a: [{ x: 1 }, [1], "s"] })).not.toThrowError();
    expect(() => validator.validate({ a: [] })).not.toThrowError();
  });
  it("still checks the type", () => {
    expect(() => validator.validate({ a: { x: 1 } })).toThrowError();
  });
});

describe("multipleOf with decimals", () => {
  test.each([
    [0.0075, 0.0001],
    [0.05, 0.01],
    [12.5, 0.1],
    [1.1, 0.1],
    [-0.05, 0.01],
    [0, 0.01],
    [4.5, 1.5],
  ])("%d is a multiple of %d", (value, multipleOf) => {
    const validator = new FakeCabidela({ type: "number", multipleOf });
    expect(() => validator.validate(value)).not.toThrowError();
  });

  test.each([
    [0.00751, 0.0001],
    [0.055, 0.01],
    [12.55, 0.1],
    [35, 1.5],
    [7, 2],
  ])("%d is not a multiple of %d", (value, multipleOf) => {
    const validator = new FakeCabidela({ type: "number", multipleOf });
    expect(() => validator.validate(value)).toThrowError();
  });
});
