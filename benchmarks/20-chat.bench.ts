import { describe } from "vite-plus/test";
import { benchEngines } from "./lib/utils";
import { chatSchema, chatPayload } from "./lib/schemas-n-payloads";

const chat200 = chatPayload(200);

const round = (prefix: string, options?: any) => {
  describe(`${prefix}: Chat messages with oneOf content`, () => {
    const testFn = (validator: any) => {
      validator.validate(chat200);
    };
    benchEngines(chatSchema, testFn, 1000, options);
  });
};

round("single");
round("session", { session: true });
