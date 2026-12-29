import { expect, describe, test } from "vitest";
import { Cabidela } from "../src";

// https://github.com/cloudflare/cabidela/issues/16
describe("issue #16: constructing a validator must not mutate the caller's schema", () => {
  const makeSchema = () => ({
    $id: "http://example.com/schemas/main",
    type: "object",
    properties: {
      name: { type: "string" },
      balance: { $ref: "$defs#/balance" },
    },
    required: ["name", "balance"],
    $defs: {
      balance: {
        type: "object",
        properties: {
          currency: { type: "string" },
          amount: { type: "number" },
        },
      },
    },
  });

  test.skipIf(process.env.AJV)("keeps $defs on the schema passed to the constructor", () => {
    const schema = makeSchema();
    const before = structuredClone(schema);
    new Cabidela(schema, { applyDefaults: true });
    expect(schema).toStrictEqual(before);
  });

  test.skipIf(process.env.AJV)("keeps $defs after validating with applyDefaults", () => {
    const schema = makeSchema();
    const before = structuredClone(schema);
    const cabidela = new Cabidela(schema, { applyDefaults: true });
    expect(cabidela.validate({ name: "Alice", balance: { currency: "USD", amount: 100 } })).toBe(true);
    expect(schema).toStrictEqual(before);
  });

  test.skipIf(process.env.AJV)("a second validator built from the same schema object still resolves $defs", () => {
    const schema = makeSchema();
    new Cabidela(schema);
    const second = new Cabidela(schema, {
      subSchemas: [{ $id: "http://example.com/schemas/customer", contacts: { type: "object" } }],
    });
    // With subSchemas the refs are inlined, so the $defs entry must still be there.
    expect(second.getSchema().properties.balance).toStrictEqual({
      type: "object",
      properties: {
        currency: { type: "string" },
        amount: { type: "number" },
      },
    });
    expect(second.validate({ name: "Alice", balance: { currency: "USD", amount: 1 } })).toBe(true);
    expect(() => second.validate({ name: "Alice", balance: { currency: 5 } })).toThrowError();
  });
});
