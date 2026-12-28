import { test } from "vite-plus/test";
import type { BenchRegistration } from "vite-plus/test";
import { FakeCabidela } from "../../tests/lib/fake-cabidela";
const benchDefaultOptions = { throws: true };

export const benchEngines = (schema: any, testFn: any, iterations: number, options?: any) => {
  let validator: any = false;
  let validatorAJV: any = false;
  let validatorAJVStatic: any = false;

  if (options?.session) {
    validator = new FakeCabidela(schema);
    validatorAJV = new FakeCabidela(schema, { useAJV: true });
    if (options?.$id) {
      validatorAJVStatic = new FakeCabidela({ ...schema, $id: options?.$id }, { useAJVStatic: true });
    }
  }

  test("engines", { timeout: 120_000 }, async ({ bench }) => {
    const engines: Array<BenchRegistration<string>> = [
      bench("Cabidela", () => {
        testFn(validator || new FakeCabidela(schema));
      }),
      bench("Ajv", () => {
        testFn(validatorAJV || new FakeCabidela(schema, { useAJV: true }));
      }),
    ];
    if (options?.$id) {
      engines.push(
        bench("Ajv static", () => {
          testFn(validatorAJVStatic || new FakeCabidela({ ...schema, $id: options?.$id }, { useAJVStatic: true }));
        }),
      );
    }
    await bench.compare(...engines, { ...benchDefaultOptions, iterations });
  });
};
