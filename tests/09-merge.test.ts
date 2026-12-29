import { expect, describe, test } from "vitest";
import { FakeCabidela } from "./lib/fake-cabidela";

describe("$merge", () => {
  test.skipIf(process.env.AJV)("two objects", () => {
    let schema = {
      $merge: {
        source: {
          type: "object",
          properties: { p: { type: "string" } },
          additionalProperties: false,
        },
        with: {
          properties: { q: { type: "number" } },
        },
      },
    };
    const cabidela = new FakeCabidela(schema, { useMerge: true });
    schema = cabidela.getSchema();
    expect(schema).toStrictEqual({
      type: "object",
      properties: { p: { type: "string" }, q: { type: "number" } },
      additionalProperties: false,
    });
  });

  test.skipIf(process.env.AJV)("two objects, with arrays", () => {
    let schema = {
      $merge: {
        source: {
          type: "object",
          properties: { p: [1, 2] },
        },
        with: {
          properties: { p: [3, 4] },
        },
      },
    };
    const cabidela = new FakeCabidela(schema, { useMerge: true });
    schema = cabidela.getSchema();
    expect(schema).toStrictEqual({
      type: "object",
      properties: { p: [1, 2, 3, 4] },
    });
  });

  test.skipIf(process.env.AJV)("two objects, with $defs and $ref", () => {
    let schema = {
      $merge: {
        source: {
          type: "object",
          properties: { p: { type: "string" } },
          additionalProperties: false,
        },
        with: {
          properties: {
            q: {
              type: "string",
              maxLength: { $ref: "$defs#/max_tokens" },
            },
          },
        },
      },
      $defs: {
        max_tokens: 250,
      },
    };
    const cabidela = new FakeCabidela(schema, { useMerge: true });
    schema = cabidela.getSchema();
    expect(schema).toStrictEqual({
      $defs: { max_tokens: 250 },
      type: "object",
      properties: { p: { type: "string" }, q: { type: "string", maxLength: 250 } },
      additionalProperties: false,
    });
  });
});

describe("$merge arrays and mismatched types", () => {
  test.skipIf(process.env.AJV)("arrays of objects are concatenated", () => {
    const cabidela = new FakeCabidela(
      { $merge: { source: { oneOf: [{ type: "string" }] }, with: { oneOf: [{ type: "number" }] } } },
      { useMerge: true },
    );
    expect(cabidela.getSchema()).toStrictEqual({ oneOf: [{ type: "string" }, { type: "number" }] });
  });

  test.skipIf(process.env.AJV)("with wins when the types differ", () => {
    const cabidela = new FakeCabidela(
      { $merge: { source: { type: "object", enum: { a: 1 }, default: null }, with: { enum: ["a"], default: { b: 1 } } } },
      { useMerge: true },
    );
    expect(cabidela.getSchema()).toStrictEqual({ type: "object", enum: ["a"], default: { b: 1 } });
  });
});

describe("$merge with property names from Object.prototype", () => {
  test.skipIf(process.env.AJV)("constructor", () => {
    const cabidela = new FakeCabidela(
      {
        $merge: {
          source: { type: "object", properties: { constructor: { type: "string" } } },
          with: { properties: { foo: { type: "string" } } },
        },
      },
      { useMerge: true },
    );
    // toStrictEqual treats an own "constructor" key as the object's type, so compare the JSON
    expect(JSON.stringify(cabidela.getSchema())).toBe(
      JSON.stringify({ type: "object", properties: { constructor: { type: "string" }, foo: { type: "string" } } }),
    );
  });
});
