import { expect, test, describe, it } from "vite-plus/test";
import { FakeCabidela } from "./lib/fake-cabidela";

describe("allOf, two properties", () => {
  let schema = {
    allOf: [{ type: "string" }, { maxLength: 5 }],
  };

  let validator = new FakeCabidela(schema);

  it("short string", () => {
    expect(() => validator.validate("short")).not.toThrowError();
  });
  it("long string", () => {
    expect(() => validator.validate("too long")).toThrowError();
  });
});

describe("allOf, two objects", () => {
  let schema = {
    type: "object",
    allOf: [
      {
        properties: {
          string: {
            type: "string",
          },
        },
      },
      {
        properties: {
          number: {
            type: "number",
          },
        },
      },
    ],
  };
  let validator = new FakeCabidela(schema);

  it("string is string, number is number", () => {
    expect(() => validator.validate({ string: "string", number: 10 })).not.toThrowError();
  });
  it("string is string, number is string", () => {
    expect(() => validator.validate({ string: "string", number: "string" })).toThrowError();
  });
});

describe("anyOf, two conditions", () => {
  let schema = {
    anyOf: [
      { type: "string", maxLength: 5 },
      { type: "number", minimum: 0 },
    ],
  };

  let validator = new FakeCabidela(schema);

  it("short string", () => {
    expect(() => validator.validate("short")).not.toThrowError();
  });
  it("too long string", () => {
    expect(() => validator.validate("too long")).toThrowError();
  });
  it("bigger than 0 number", () => {
    expect(() => validator.validate(12)).not.toThrowError();
  });
  it("negative number", () => {
    expect(() => validator.validate(-5)).toThrowError();
  });
});

describe("oneOf, two conditions", () => {
  let schema = {
    oneOf: [
      { type: "number", multipleOf: 5 },
      { type: "number", multipleOf: 3 },
    ],
  };

  let validator = new FakeCabidela(schema);

  it("number is multipleOf", () => {
    expect(() => validator.validate(5)).not.toThrowError();
  });
  it("number is multipleOf", () => {
    expect(() => validator.validate(9)).not.toThrowError();
  });
  it("number is not multipleOf", () => {
    expect(() => validator.validate(2)).toThrowError();
  });
});

describe("oneOf, string or object", () => {
  const object = { type: "object", properties: { text: { type: "string" } } };
  const nested = new FakeCabidela({
    type: "object",
    properties: { content: { oneOf: [{ type: "string" }, { type: "array", items: object }, object] } },
  });
  const root = new FakeCabidela({ oneOf: [{ type: "string" }, object] });

  it("string matches only the string branch", () => {
    expect(() => nested.validate({ content: "hello" })).not.toThrowError();
    expect(() => root.validate("hello")).not.toThrowError();
  });
  it("object matches only the object branch", () => {
    expect(() => nested.validate({ content: { text: "hello" } })).not.toThrowError();
    expect(() => root.validate({ text: "hello" })).not.toThrowError();
  });
  it("array matches only the array branch", () => {
    expect(() => nested.validate({ content: [{ text: "hello" }] })).not.toThrowError();
  });
  it("no branch matches", () => {
    expect(() => nested.validate({ content: true })).toThrowError();
    expect(() => root.validate(1)).toThrowError();
  });
});

describe("type object rejects non-objects", () => {
  const validator = new FakeCabidela({
    type: "object",
    properties: { x: { type: "object", properties: { a: { type: "string" } } } },
  });

  it("object", () => {
    expect(() => validator.validate({ x: { a: "a" } })).not.toThrowError();
  });
  it("missing optional property", () => {
    expect(() => validator.validate({})).not.toThrowError();
  });
  it.each([["string"], [1], [true], [null], [["a"]]])("%j", (x) => {
    expect(() => validator.validate({ x })).toThrowError();
  });
});

describe("type array rejects non-arrays", () => {
  const validator = new FakeCabidela({
    type: "object",
    properties: { x: { type: "array", items: { type: "object" } } },
  });

  it("array", () => {
    expect(() => validator.validate({ x: [{}] })).not.toThrowError();
  });
  it("missing optional property", () => {
    expect(() => validator.validate({})).not.toThrowError();
  });
  it.each([["string"], [1], [true], [null], [{ a: 1 }]])("%j", (x) => {
    expect(() => validator.validate({ x })).toThrowError();
  });
});

describe("oneOf on an absent optional property", () => {
  const validator = new FakeCabidela({
    type: "object",
    properties: {
      prompt: { type: "string" },
      image: { oneOf: [{ type: "array", items: { type: "number" } }, { type: "string" }] },
    },
  });

  it("absent", () => {
    expect(() => validator.validate({ prompt: "hello" })).not.toThrowError();
  });
  it("present and valid", () => {
    expect(() => validator.validate({ prompt: "hello", image: "binary" })).not.toThrowError();
    expect(() => validator.validate({ prompt: "hello", image: [1, 2, 3] })).not.toThrowError();
  });
  it("present and invalid", () => {
    expect(() => validator.validate({ prompt: "hello", image: true })).toThrowError();
  });
});

describe("oneOf on an absent required property", () => {
  const validator = new FakeCabidela({
    type: "object",
    properties: { image: { oneOf: [{ type: "array" }, { type: "string" }] } },
    required: ["image"],
  });

  it("absent", () => {
    expect(() => validator.validate({})).toThrowError();
  });
});

describe("oneOf on an absent optional property, with defaults", () => {
  it("doesn't apply any branch default", () => {
    const validator = new FakeCabidela(
      {
        type: "object",
        properties: { image: { oneOf: [{ type: "string", default: "a" }, { type: "number", default: 1 }] } },
      },
      { applyDefaults: true },
    );
    const payload: any = {};
    expect(() => validator.validate(payload)).not.toThrowError();
    expect(payload).toStrictEqual({});
  });
});

describe("oneOf branches without a type", () => {
  const validator = new FakeCabidela({
    type: "object",
    properties: { x: { oneOf: [{ type: "number" }, { pattern: "^a" }] } },
  });

  it("matches the untyped branch", () => {
    expect(() => validator.validate({ x: "abc" })).not.toThrowError();
  });
  it("matches no branch", () => {
    expect(() => validator.validate({ x: "xyz" })).toThrowError();
  });
});

describe("allOf without a type", () => {
  const validator = new FakeCabidela({
    type: "object",
    properties: { s: { allOf: [{ minLength: 1 }, { maxLength: 3 }] } },
    required: ["s"],
  });

  it("valid", () => {
    expect(() => validator.validate({ s: "abc" })).not.toThrowError();
  });
});

describe("failed branches don't leak evaluated properties", () => {
  const validator = new FakeCabidela({
    type: "object",
    properties: {
      x: {
        oneOf: [
          { type: "object", additionalProperties: {}, required: ["must"] },
          { type: "object", properties: { a: { type: "number" } }, unevaluatedProperties: false },
        ],
      },
    },
  });

  // The AJV used by the tests is draft-07, which ignores unevaluatedProperties (AJV 2020 agrees with this test)
  test.skipIf(process.env.AJV)("second branch still rejects the unevaluated key", () => {
    expect(() => validator.validate({ x: { a: 1, k: "s" } })).toThrowError();
  });
  it("second branch matches", () => {
    expect(() => validator.validate({ x: { a: 1 } })).not.toThrowError();
  });
});

describe("false in composition", () => {
  it("oneOf", () => {
    const validator = new FakeCabidela({ oneOf: [false, { type: "string" }] });
    expect(() => validator.validate("x")).not.toThrowError();
    expect(() => validator.validate(1)).toThrowError();
  });
  it("anyOf", () => {
    const validator = new FakeCabidela({ anyOf: [false] });
    expect(() => validator.validate("x")).toThrowError();
  });
  it("allOf", () => {
    const validator = new FakeCabidela({ allOf: [false, { type: "string" }] });
    expect(() => validator.validate("x")).toThrowError();
  });
});
