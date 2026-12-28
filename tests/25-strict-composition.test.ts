import { expect, describe, it, test } from "vite-plus/test";
import { FakeCabidela } from "./lib/fake-cabidela";

describe("nested anyOf", () => {
  const validator = new FakeCabidela({
    type: "object",
    properties: { x: { anyOf: [{ type: "string" }, { type: "number" }] } },
  });

  it("present and invalid", () => {
    expect(() => validator.validate({ x: true })).toThrowError();
  });
  it("present and valid", () => {
    expect(() => validator.validate({ x: 1 })).not.toThrowError();
  });
  it("absent", () => {
    expect(() => validator.validate({})).not.toThrowError();
  });
});

describe("nested allOf", () => {
  const validator = new FakeCabidela({
    type: "object",
    properties: {
      s: { allOf: [{ type: "string" }, { minLength: 3 }] },
      o: { type: "object", allOf: [{ properties: { a: { type: "string" } } }, { required: ["a"] }] },
    },
  });

  it("present and invalid", () => {
    expect(() => validator.validate({ s: "a" })).toThrowError();
    expect(() => validator.validate({ o: "str" })).toThrowError();
    expect(() => validator.validate({ o: {} })).toThrowError();
  });
  it("present and valid", () => {
    expect(() => validator.validate({ s: "abc", o: { a: "a" } })).not.toThrowError();
  });
  it("absent", () => {
    expect(() => validator.validate({})).not.toThrowError();
  });
});

describe("required checks presence", () => {
  it("required key without a properties entry", () => {
    const validator = new FakeCabidela({ type: "object", properties: { b: { type: "number" } }, required: ["a"] });
    expect(() => validator.validate({ a: 1 })).not.toThrowError();
    expect(() => validator.validate({ b: 1 })).toThrowError();
  });
  it("required object with no matching properties", () => {
    const validator = new FakeCabidela({
      type: "object",
      properties: { x: { type: "object", properties: { a: { type: "string" } } } },
      required: ["x"],
    });
    expect(() => validator.validate({ x: {} })).not.toThrowError();
    expect(() => validator.validate({})).toThrowError();
  });
  it("absent optional object with its own required", () => {
    const validator = new FakeCabidela({
      type: "object",
      properties: { o: { type: "object", properties: { a: { type: "string" } }, required: ["a"] } },
    });
    expect(() => validator.validate({})).not.toThrowError();
    expect(() => validator.validate({ o: {} })).toThrowError();
    expect(() => validator.validate({ o: { a: "a" } })).not.toThrowError();
  });
});

describe("allOf checks each entry", () => {
  it("properties in several entries", () => {
    const validator = new FakeCabidela({
      type: "object",
      allOf: [{ properties: { s: { type: "string" } } }, { properties: { n: { type: "number" } } }],
    });
    expect(() => validator.validate({ s: "s", n: 1 })).not.toThrowError();
    expect(() => validator.validate({ s: 1, n: 1 })).toThrowError();
    expect(() => validator.validate({ s: "s", n: "n" })).toThrowError();
  });
  it("the same property in several entries, not required", () => {
    const validator = new FakeCabidela({
      type: "object",
      allOf: [{ properties: { a: { type: "string" } } }, { properties: { a: { type: "string", maxLength: 3 } } }],
    });
    expect(() => validator.validate({ a: "abc" })).not.toThrowError();
    expect(() => validator.validate({ a: "abcdef" })).toThrowError();
    expect(() => validator.validate({ a: 5 })).toThrowError();
  });
  // The tests' AJV uses removeAdditional, which strips the property instead of failing (plain AJV 2020 agrees)
  test.skipIf(process.env.AJV)("additionalProperties: false only knows its own entry's properties", () => {
    const validator = new FakeCabidela({
      type: "object",
      allOf: [{ properties: { a: { type: "string" } } }, { properties: { b: { type: "string" } }, additionalProperties: false }],
    });
    expect(() => validator.validate({ a: "x", b: "y" })).toThrowError();
    expect(() => validator.validate({ b: "y" })).not.toThrowError();
  });
  it("required in one entry, properties in another", () => {
    const validator = new FakeCabidela({
      type: "object",
      allOf: [{ required: ["a"] }, { properties: { b: { type: "string" } }, required: ["b"] }],
    });
    expect(() => validator.validate({ a: 1, b: "x" })).not.toThrowError();
    expect(() => validator.validate({ b: "x" })).toThrowError();
  });
});

describe("string and number keywords without a type", () => {
  const validator = new FakeCabidela({
    type: "object",
    properties: { s: { maxLength: 3 }, n: { maximum: 3 } },
  });

  it("apply to values of that type", () => {
    expect(() => validator.validate({ s: "abcd" })).toThrowError();
    expect(() => validator.validate({ n: 4 })).toThrowError();
  });
  it("ignore values of other types", () => {
    expect(() => validator.validate({ s: 12345, n: "abcd" })).not.toThrowError();
  });
});

describe("defaults for absent arrays and objects", () => {
  const schema = {
    type: "object",
    properties: {
      a: { type: "array", default: [1] },
      o: { type: "object", properties: { x: { type: "number" } }, default: { x: 1 } },
    },
  };

  it("are applied", () => {
    const validator = new FakeCabidela(schema, { applyDefaults: true });
    const payload: any = {};
    validator.validate(payload);
    expect(payload).toStrictEqual({ a: [1], o: { x: 1 } });
  });
  it("don't replace present values", () => {
    const validator = new FakeCabidela(schema, { applyDefaults: true });
    const payload: any = { a: [2], o: { x: 2 } };
    validator.validate(payload);
    expect(payload).toStrictEqual({ a: [2], o: { x: 2 } });
  });
  test.skipIf(process.env.AJV)("are copies, not the schema's object", () => {
    const validator = new FakeCabidela(schema, { applyDefaults: true });
    const first: any = {};
    validator.validate(first);
    first.a.push(2);
    first.o.x = 2;
    const second: any = {};
    validator.validate(second);
    expect(second).toStrictEqual({ a: [1], o: { x: 1 } });
  });
});

describe("the rest of the schema still applies after oneOf/anyOf", () => {
  for (const keyword of ["oneOf", "anyOf"]) {
    it(`${keyword} of required lists with properties`, () => {
      const validator = new FakeCabidela({
        type: "object",
        properties: { a: { type: "string" }, b: { type: "string" } },
        [keyword]: [{ required: ["a"] }, { required: ["b"] }],
      });
      expect(() => validator.validate({ a: "x" })).not.toThrowError();
      expect(() => validator.validate({ a: 5 })).toThrowError();
      expect(() => validator.validate({ c: "x" })).toThrowError();
    });
  }
  it("parent required", () => {
    const validator = new FakeCabidela({
      type: "object",
      properties: { a: { type: "string" } },
      required: ["c"],
      oneOf: [{ required: ["a"] }],
    });
    expect(() => validator.validate({ a: "x" })).toThrowError();
    expect(() => validator.validate({ a: "x", c: 1 })).not.toThrowError();
  });
  // The tests' AJV uses removeAdditional, which strips the property instead of failing (plain AJV 2020 agrees)
  test.skipIf(process.env.AJV)("parent additionalProperties", () => {
    const validator = new FakeCabidela({
      type: "object",
      properties: { a: { type: "string" }, b: { type: "string" } },
      anyOf: [{ required: ["a"] }, { required: ["b"] }],
      additionalProperties: false,
    });
    expect(() => validator.validate({ a: "x" })).not.toThrowError();
    expect(() => validator.validate({ a: "x", zzz: 1 })).toThrowError();
  });
});

describe("allOf entries don't see each other's evaluated properties", () => {
  // The tests' AJV is draft-07, which ignores unevaluatedProperties (AJV 2020 agrees with this test)
  test.skipIf(process.env.AJV)("in either order", () => {
    const a = { properties: { a: { type: "string" } } };
    const b = { properties: { b: { type: "string" } }, unevaluatedProperties: false };
    for (const allOf of [[a, b], [b, a]]) {
      const validator = new FakeCabidela({ type: "object", allOf });
      expect(() => validator.validate({ a: "x", b: "y" })).toThrowError();
    }
  });
});

describe("object and array defaults are validated and filled in", () => {
  it("an object default gets its properties' defaults", () => {
    const validator = new FakeCabidela(
      {
        type: "object",
        properties: { o: { type: "object", default: { b: 2 }, properties: { a: { type: "number", default: 1 } } } },
      },
      { applyDefaults: true },
    );
    const payload: any = {};
    validator.validate(payload);
    expect(payload).toStrictEqual({ o: { b: 2, a: 1 } });
  });
  it("an array default's items get their defaults", () => {
    const validator = new FakeCabidela(
      {
        type: "object",
        properties: {
          a: { type: "array", default: [{}], items: { type: "object", properties: { x: { type: "number", default: 1 } } } },
        },
      },
      { applyDefaults: true },
    );
    const payload: any = {};
    validator.validate(payload);
    expect(payload).toStrictEqual({ a: [{ x: 1 }] });
  });
  it("an invalid object default is rejected", () => {
    const validator = new FakeCabidela(
      { type: "object", properties: { o: { type: "object", default: { a: "s" }, properties: { a: { type: "number" } } } } },
      { applyDefaults: true },
    );
    expect(() => validator.validate({})).toThrowError();
  });
});

describe("properties' defaults create an absent object only if they meet its required keys", () => {
  const o = { type: "object", properties: { a: { type: "number", default: 1 }, b: { type: "number" } } };

  test.skipIf(process.env.AJV)("created when there are no required keys", () => {
    const validator = new FakeCabidela({ type: "object", properties: { o } }, { applyDefaults: true });
    const payload: any = {};
    validator.validate(payload);
    expect(payload).toStrictEqual({ o: { a: 1 } });
  });
  test.skipIf(process.env.AJV)("created when defaults meet the required keys", () => {
    const validator = new FakeCabidela({ type: "object", properties: { o: { ...o, required: ["a"] } } }, { applyDefaults: true });
    const payload: any = {};
    validator.validate(payload);
    expect(payload).toStrictEqual({ o: { a: 1 } });
  });
  it("not created otherwise", () => {
    const validator = new FakeCabidela({ type: "object", properties: { o: { ...o, required: ["a", "b"] } } }, { applyDefaults: true });
    const payload: any = {};
    expect(() => validator.validate(payload)).not.toThrowError();
    expect(payload).toStrictEqual({});
  });
  it("not created otherwise, inside a oneOf branch", () => {
    const validator = new FakeCabidela(
      {
        type: "object",
        oneOf: [
          { properties: { k: { const: "x" }, o: { ...o, required: ["a", "b"] } }, required: ["k"] },
          { properties: { k: { const: "y" } }, required: ["k"] },
        ],
      },
      { applyDefaults: true },
    );
    const payload: any = { k: "x" };
    expect(() => validator.validate(payload)).not.toThrowError();
    expect(payload).toStrictEqual({ k: "x" });
  });
});

// The tests' AJV is draft-07, which ignores unevaluatedProperties (AJV 2020 agrees with these tests)
describe("unevaluatedProperties sees properties evaluated by subschemas", () => {
  test.skipIf(process.env.AJV)("oneOf branches", () => {
    const validator = new FakeCabidela({
      type: "object",
      properties: { model: { type: "string" } },
      oneOf: [
        { properties: { prompt: { type: "string" } }, required: ["prompt"] },
        { properties: { messages: { type: "array" } }, required: ["messages"] },
      ],
      unevaluatedProperties: false,
    });
    expect(() => validator.validate({ model: "m", prompt: "p" })).not.toThrowError();
    expect(() => validator.validate({ model: "m", prompt: "p", other: 1 })).toThrowError();
  });
  test.skipIf(process.env.AJV)("nested anyOf branches", () => {
    const validator = new FakeCabidela({
      type: "object",
      properties: { o: { type: "object", anyOf: [{ properties: { a: { type: "string" } } }], unevaluatedProperties: false } },
    });
    expect(() => validator.validate({ o: { a: "x" } })).not.toThrowError();
    expect(() => validator.validate({ o: { a: "x", b: 1 } })).toThrowError();
  });
  test.skipIf(process.env.AJV)("object-valued properties in allOf entries", () => {
    const validator = new FakeCabidela({
      type: "object",
      allOf: [{ properties: { a: { type: "object" }, b: { type: "array", items: { type: "object" } } } }],
      unevaluatedProperties: false,
    });
    expect(() => validator.validate({ a: {}, b: [{}] })).not.toThrowError();
    expect(() => validator.validate({ a: {}, c: 1 })).toThrowError();
  });
  test.skipIf(process.env.AJV)("not doesn't evaluate properties", () => {
    const validator = new FakeCabidela({
      type: "object",
      not: { properties: { a: { type: "number" } }, required: ["a"] },
      unevaluatedProperties: false,
    });
    expect(() => validator.validate({ a: "x" })).toThrowError();
  });
});

describe("defaults inside oneOf branches", () => {
  const branches = (extra: any) => ({
    type: "object",
    oneOf: [
      { properties: { k: { const: "x" }, ...extra }, required: ["k"] },
      { properties: { k: { const: "y" } }, required: ["k"] },
    ],
  });

  test.skipIf(process.env.AJV)("an array default gets its items' defaults", () => {
    const validator = new FakeCabidela(
      branches({ a: { type: "array", default: [{}], items: { type: "object", properties: { q: { default: 1 } } } } }),
      { applyDefaults: true },
    );
    const payload: any = { k: "x" };
    validator.validate(payload);
    expect(payload).toStrictEqual({ k: "x", a: [{ q: 1 }] });
  });
  test.skipIf(process.env.AJV)("an invalid default fails the branch", () => {
    const validator = new FakeCabidela(branches({ o: { type: "object", default: "str" } }), { applyDefaults: true });
    const payload: any = { k: "x" };
    expect(() => validator.validate(payload)).toThrowError();
    expect(payload).toStrictEqual({ k: "x" });
  });
});

describe("parent default with anyOf", () => {
  it("is applied when the property is absent", () => {
    const validator = new FakeCabidela(
      { type: "object", properties: { x: { default: "d", anyOf: [{ type: "string" }, { type: "number" }] } } },
      { applyDefaults: true },
    );
    const payload: any = {};
    validator.validate(payload);
    expect(payload).toStrictEqual({ x: "d" });
  });
});

describe("an absent required property fails whatever its schema", () => {
  const schemas: Array<[string, any]> = [
    ["anyOf", { anyOf: [{ type: "string" }, { type: "number" }] }],
    ["oneOf", { oneOf: [{ type: "string" }, { type: "number" }] }],
    ["allOf", { allOf: [{ type: "string" }, { minLength: 1 }] }],
    ["nested anyOf", { anyOf: [{ anyOf: [{ type: "string" }] }, { type: "number" }] }],
    ["array without items", { type: "array" }],
    ["true", true],
  ];
  for (const [name, x] of schemas) {
    it(name, () => {
      const validator = new FakeCabidela({ type: "object", properties: { x }, required: ["x"] });
      expect(() => validator.validate({})).toThrowError();
      expect(() => validator.validate({ y: 1 })).toThrowError();
    });
    test.skipIf(process.env.AJV)(`${name}, with applyDefaults`, () => {
      const validator = new FakeCabidela({ type: "object", properties: { x }, required: ["x"] }, { applyDefaults: true });
      expect(() => validator.validate({})).toThrowError();
    });
  }
});

describe("parent default with oneOf", () => {
  it("is applied when the property is absent", () => {
    const validator = new FakeCabidela(
      { type: "object", properties: { x: { default: "d", oneOf: [{ type: "string" }, { type: "number" }] } } },
      { applyDefaults: true },
    );
    const payload: any = {};
    validator.validate(payload);
    expect(payload).toStrictEqual({ x: "d" });
  });
});
