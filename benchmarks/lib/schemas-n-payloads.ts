export const allOfSimple = {
  allOf: [{ type: "string" }, { maxLength: 5 }],
};

export const allOfTwo = {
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

export const anyOfTwo = {
  anyOf: [
    { type: "string", maxLength: 5 },
    { type: "number", minimum: 0 },
  ],
};

export const oneOfTwo = {
  oneOf: [
    { type: "number", multipleOf: 5 },
    { type: "number", multipleOf: 3 },
  ],
};

export const chatSchema = {
  type: "object",
  properties: {
    model: { type: "string", pattern: "^[a-z0-9-]+$" },
    temperature: { type: "number", minimum: 0, maximum: 2 },
    messages: {
      type: "array",
      items: {
        type: "object",
        properties: {
          role: { type: "string", enum: ["system", "user", "assistant", "tool"] },
          content: {
            oneOf: [
              { type: "string", maxLength: 100000 },
              {
                type: "array",
                items: {
                  type: "object",
                  properties: { type: { type: "string" }, text: { type: "string" } },
                  required: ["type"],
                },
              },
            ],
          },
          name: { type: "string", pattern: "^[a-zA-Z0-9_-]+$" },
        },
        required: ["role", "content"],
      },
    },
  },
  required: ["messages"],
};

export const chatPayload = (messages: number) => ({
  model: "llama-3",
  temperature: 0.6,
  messages: Array.from({ length: messages }, (_, i) => ({
    role: i % 2 ? "assistant" : "user",
    name: `user_${i}`,
    content: i % 3 ? "hello world ".repeat(5) : [{ type: "text", text: "hi" }],
  })),
});

export const imageSchema = {
  type: "object",
  properties: {
    image: {
      type: "array",
      items: {
        type: "number",
      },
    },
  },
  required: ["image"],
};

export const twoLevelImageSchema = {
  type: "object",
  properties: {
    child: {
      type: "object",
      properties: {
        image: {
          type: "array",
          items: {
            type: "number",
          },
        },
      },
      required: ["image"],
    },
  },
};

export const nestedSchema = (depth: number) =>
  Array.from({ length: depth }, () => "properties").reduce(
    (prev: any, current: any) => ({
      type: "object",
      [current]: {
        image: {
          type: "array",
          items: {
            type: "number",
          },
        },
        child: {
          ...prev,
        },
      },
      required: ["image", "child"],
    }),
    {
      type: "object",
      properties: {
        image: {
          type: "array",
          items: {
            type: "number",
          },
        },
      },
      required: ["image"],
    },
  );

export const nestedPayload = (depth: any) =>
  Array.from({ length: depth }, () => "child").reduce(
    (prev, current) => ({ [current]: { image: Array.from({ length: 100 }, (_, i) => i + 1), ...prev } }),
    {},
  );

export const nestedPayloadComplex = (depth: any) =>
  Array.from({ length: depth }, () => "child").reduce(
    (prev, current) => ({ image: Array.from({ length: 100 }, (_, i) => i + 1), [current]: { ...prev } }),
    {
      image: Array.from({ length: 100 }, (_, i) => i + 1),
    },
  );
