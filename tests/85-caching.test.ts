import { expect, describe, it, test } from "vite-plus/test";
import { FakeCabidela } from "./lib/fake-cabidela";
import { Cabidela } from "../src";

describe("repeated validations on the same instance", () => {
  const object = { type: "object", properties: { a: { type: "string" } }, required: ["a"] };
  const cases: Array<[string, any, any, any]> = [
    ["oneOf", { oneOf: [{ type: "string" }, object] }, { a: "x" }, { a: 1 }],
    ["anyOf", { anyOf: [{ type: "number" }, object] }, { a: "x" }, true],
    ["allOf", { allOf: [{ type: "string" }, { maxLength: 3 }] }, "abc", "abcd"],
    ["pattern", { type: "string", pattern: "^a" }, "abc", "xyz"],
  ];
  for (const [name, schema, valid, invalid] of cases) {
    it(name, () => {
      const validator = new FakeCabidela(schema);
      for (let i = 0; i < 3; i++) {
        expect(() => validator.validate(structuredClone(valid))).not.toThrowError();
        expect(() => validator.validate(structuredClone(invalid))).toThrowError();
      }
    });
  }
});

describe("cache invalidation", () => {
  test.skipIf(process.env.AJV)("setSchema", () => {
    const cabidela = new Cabidela({ oneOf: [{ type: "string" }, { type: "number" }] });
    expect(() => cabidela.validate(true)).toThrowError();
    cabidela.setSchema({ oneOf: [{ type: "string" }, { type: "boolean" }] });
    expect(() => cabidela.validate(true)).not.toThrowError();
  });

  test.skipIf(process.env.AJV)("setSchema with the same object after mutating it", () => {
    const schema = { oneOf: [{ type: "string" }, { type: "number" }] as Array<any> };
    const cabidela = new Cabidela(schema);
    expect(() => cabidela.validate(true)).toThrowError();
    schema.oneOf.push({ type: "boolean" });
    cabidela.setSchema(schema);
    expect(() => cabidela.validate(true)).not.toThrowError();
  });
});

describe("pattern edge cases", () => {
  test.skipIf(process.env.AJV)("invalid pattern fails every time", () => {
    const cabidela = new Cabidela({ type: "string", pattern: "([" });
    for (let i = 0; i < 2; i++) expect(() => cabidela.validate("x")).toThrowError(/patttern/);
  });

  test.skipIf(process.env.AJV)("RegExp with the g flag isn't shared between validations", () => {
    const cabidela = new Cabidela({ type: "string", pattern: /a/g });
    for (let i = 0; i < 3; i++) expect(() => cabidela.validate("a")).not.toThrowError();
  });
});

describe("errors", () => {
  test.skipIf(process.env.AJV)("user-facing errors keep their stack trace", () => {
    const cabidela = new Cabidela({ oneOf: [{ type: "string" }, { type: "number" }] });
    try {
      cabidela.validate(true);
      expect.unreachable();
    } catch (e: any) {
      expect(e.stack.split("\n").length).toBeGreaterThan(1);
    }
  });

  test.skipIf(process.env.AJV)("works when Error.stackTraceLimit is read-only", () => {
    const descriptor = Object.getOwnPropertyDescriptor(Error, "stackTraceLimit")!;
    Object.defineProperty(Error, "stackTraceLimit", { ...descriptor, writable: false });
    try {
      const cabidela = new Cabidela({ oneOf: [{ type: "string" }, { type: "number" }] });
      expect(() => cabidela.validate("x")).not.toThrowError();
      expect(() => cabidela.validate(true)).toThrowError(/0 matches found/);
    } finally {
      Object.defineProperty(Error, "stackTraceLimit", descriptor);
    }
  });
});
