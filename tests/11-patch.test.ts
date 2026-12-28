import { expect, describe, test } from "vite-plus/test";
import { FakeCabidela } from "./lib/fake-cabidela";

describe("$patch", () => {
  test.skipIf(process.env.AJV)("two objects", () => {
    let schema = {
      $patch: {
        source: {
          type: "object",
          properties: {
            p: { type: "string" },
            q: { type: "number" },
          },
          additionalProperties: false,
        },
        with: {
          properties: { q: null },
        },
      },
    };
    const cabidela = new FakeCabidela(schema, { usePatch: true });
    schema = cabidela.getSchema();
    expect(schema).toStrictEqual({
      type: "object",
      properties: {
        p: { type: "string" },
      },
      additionalProperties: false,
    });
  });
});

describe("$patch removals", () => {
  const patch = (source: any, patchWith: any) =>
    new FakeCabidela({ $patch: { source, with: patchWith } }, { usePatch: true }).getSchema();

  test.skipIf(process.env.AJV)("a subschema whose first key holds an object", () => {
    expect(
      patch(
        { type: "object", properties: { p: { type: "string" }, q: { properties: { a: { type: "string" } } } } },
        { properties: { q: null } },
      ),
    ).toStrictEqual({ type: "object", properties: { p: { type: "string" } } });
    expect(
      patch({ properties: { q: { oneOf: [{ type: "string" }] }, p: {} } }, { properties: { q: null } }),
    ).toStrictEqual({ properties: { p: {} } });
  });
  test.skipIf(process.env.AJV)("an empty subschema", () => {
    expect(patch({ properties: { p: {}, q: {} } }, { properties: { q: null } })).toStrictEqual({ properties: { p: {} } });
  });
  test.skipIf(process.env.AJV)("a top-level key and an array value", () => {
    expect(patch({ type: "object", required: ["a"], additionalProperties: false }, { required: null })).toStrictEqual({
      type: "object",
      additionalProperties: false,
    });
  });
  test.skipIf(process.env.AJV)("without with", () => {
    expect(patch({ type: "string" }, undefined)).toStrictEqual({ type: "string" });
  });
  test.skipIf(process.env.AJV)("doesn't modify the source", () => {
    const source = { properties: { p: { type: "string" }, q: { type: "number" } } };
    patch(source, { properties: { q: null } });
    expect(source).toStrictEqual({ properties: { p: { type: "string" }, q: { type: "number" } } });
  });
});
