import {
  resolvePayload,
  resolvePath,
  isObject,
  pathToString,
  traverseSchema,
  EvaluatedProperties,
} from "./helpers";

// Keywords that don't validate anything
const ANNOTATIONS = new Set([
  "$id",
  "$schema",
  "$comment",
  "title",
  "description",
  "examples",
  "default",
  "deprecated",
  "readOnly",
  "writeOnly",
  "errorMessage",
  "$anchor",
  "$defs",
  "definitions",
  "format",
  "contentType",
  "contentEncoding",
  "contentMediaType",
]);

export type CabidelaOptions = {
  applyDefaults?: boolean;
  useMerge?: boolean;
  usePatch?: boolean;
  errorMessages?: boolean;
  fullErrors?: boolean;
  subSchemas?: Array<any>;
};

export type SchemaNavigation = {
  path: Array<string>;
  schema: any;
  payload: any;
  evaluatedProperties: EvaluatedProperties;
  carryProperties?: boolean;
  deferredApplyDefaults?: boolean;
  absorvErrors?: boolean;
  errors: Set<string>;
  defaultsCallbacks: Array<any>;
};

export class Cabidela {
  private schema: any;
  private options: CabidelaOptions;
  private definitions: any = {};
  private branches = new WeakMap<object, Array<any>>();
  private allOfs = new WeakMap<object, Array<any>>();
  private rests = new WeakMap<object, any>();

  constructor(schema: any, options?: CabidelaOptions) {
    this.schema = schema;
    this.options = {
      fullErrors: true,
      subSchemas: [],
      useMerge: false,
      usePatch: false,
      applyDefaults: false,
      errorMessages: false,
      ...(options || {}),
    };
    if (this.schema.hasOwnProperty("$defs")) {
      this.definitions["$defs"] = this.schema["$defs"];
      delete this.schema["$defs"];
    }
    if ((this.options.subSchemas as []).length > 0) {
      for (const subSchema of this.options.subSchemas as []) {
        this.addSchema(subSchema, false);
      }
    }
    if (this.options.useMerge || this.options.usePatch || (this.options.subSchemas as []).length > 0) {
      traverseSchema(this.options, this.definitions, this.schema);
    }
  }

  setSchema(schema: any) {
    this.schema = schema;
    this.clearCaches();
  }

  private clearCaches() {
    this.branches = new WeakMap();
    this.allOfs = new WeakMap();
    this.rests = new WeakMap();
  }

  addSchema(subSchema: any, combine: boolean = true) {
    if (subSchema.hasOwnProperty("$id")) {
      const url = URL.parse(subSchema["$id"]);
      if (url) {
        this.definitions[url.pathname.split("/").slice(-1)[0]] = subSchema;
      } else {
        throw new Error(
          "subSchemas need a valid retrieval URI $id https://json-schema.org/understanding-json-schema/structuring#retrieval-uri",
        );
      }
    } else {
      throw new Error("subSchemas need $id https://json-schema.org/understanding-json-schema/structuring#id");
    }
    if (combine == true) {
      this.clearCaches();
      traverseSchema(this.options, this.definitions, this.schema);
    }
  }

  getSchema() {
    return this.schema;
  }

  setOptions(options: CabidelaOptions) {
    this.options = { ...this.options, ...options };
  }

  throw(message: string, needle: SchemaNavigation): never {
    const error = `${message}${this.options.fullErrors && needle.absorvErrors !== true && needle.errors.size > 0 ? `: ${Array.from(needle.errors).join(", ")}` : ``}`;
    const text = this.options.errorMessages ? (needle.schema?.errorMessage ?? error) : error;
    if (needle.absorvErrors !== true) throw new Error(text);
    // Absorbed errors are always caught internally, so skip the costly stack trace capture
    const stackTraceLimit = Error.stackTraceLimit;
    try {
      Error.stackTraceLimit = 0;
    } catch (e) {
      throw new Error(text);
    }
    let absorbed: Error;
    try {
      absorbed = new Error(text);
    } finally {
      Error.stackTraceLimit = stackTraceLimit;
    }
    throw absorbed;
  }

  // After a oneOf/anyOf matches, the rest of the schema (properties, required, ...) must also be met
  private parseRest(needle: SchemaNavigation, keyword: "oneOf" | "anyOf"): number {
    let rest = this.rests.get(needle.schema);
    if (rest === undefined) {
      // Most schemas have nothing else to check: find out without allocating, and don't cache that
      for (const key in needle.schema) {
        if (key !== keyword && key !== "not" && !ANNOTATIONS.has(key)) {
          rest = {};
          for (const key in needle.schema) if (key !== keyword && key !== "not") rest[key] = needle.schema[key];
          this.rests.set(needle.schema, rest);
          break;
        }
      }
    }
    if (rest === undefined) {
      if (!this.isPresent(needle)) this.applyDefault(needle);
      return 1;
    }
    return Math.max(1, this.parseSubSchema({ ...needle, schema: rest }));
  }

  // A oneOf/anyOf/allOf list with the parent schema's type added to each subschema, cached per parent schema.
  // Without a parent type the list is used as is.
  private withParentType(cache: WeakMap<object, Array<any>>, schema: any, list: any): Array<any> {
    if (schema.type === undefined && Array.isArray(list)) return list;
    let typed = cache.get(schema);
    if (typed === undefined) {
      const type = schema.type !== undefined ? { type: schema.type } : {};
      typed = [];
      for (const key in list) typed.push(list[key] === false ? false : { ...type, ...list[key] });
      cache.set(schema, typed);
    }
    return typed;
  }

  private isPresent(needle: SchemaNavigation) {
    return resolvePath(needle.path, needle.payload) !== undefined;
  }

  throwTypeMismatch(needle: SchemaNavigation, types: Set<string>) {
    this.throw(
      `Type mismatch of '${pathToString(needle.path)}', '${needle.schema.type}' not in ${Array.from(types)
        .map((e) => `'${e}'`)
        .join(",")}`,
      needle,
    );
  }

  parseAdditionalProperties(
    needle: SchemaNavigation,
    contextAdditionalProperties: any,
    contextEvaluatedProperties: { has(path: string): boolean },
  ): number {
    let matchCount = 0;
    const { metadata, resolvedObject } = resolvePayload(needle.path, needle.payload);

    // Maps each unevaluated key to its path
    const unevaluatedProperties = new Map<string, string>();
    for (const key of metadata.properties) {
      const path = pathToString([...needle.path, key]);
      if (!contextEvaluatedProperties.has(path)) unevaluatedProperties.set(key, path);
    }

    // Setting the additionalProperties schema to false means no additional properties will be allowed.
    if (contextAdditionalProperties === false) {
      if (unevaluatedProperties.size > 0) {
        this.throw(
          `Additional or unevaluated properties '${Array.from(unevaluatedProperties.values()).join(", ")}' at '${pathToString(needle.path)}' not allowed`,
          {
            ...needle,
            schema: contextAdditionalProperties,
            payload: resolvedObject,
          },
        );
      }
    } else {
      for (const [key, path] of unevaluatedProperties) {
        if (
          this.parseSubSchema({
            path: [key],
            schema: contextAdditionalProperties,
            payload: resolvedObject,
            evaluatedProperties: new EvaluatedProperties(),
            errors: new Set(),
            defaultsCallbacks: [],
          })
        ) {
          matchCount++;
          needle.evaluatedProperties.add(path);
        }
      }
    }
    return matchCount;
  }

  // Iterates through the properties of an "object" schema
  parseObject(needle: SchemaNavigation): boolean {
    let object = resolvePath(needle.path, needle.payload);
    // child paths are this prefix + "/" + key, same as pathToString([...needle.path, key])
    const prefix = needle.path.length == 0 ? "" : pathToString(needle.path);

    // Properties counts only apply to objects, an absent property isn't checked
    if (
      (needle.schema.hasOwnProperty("minProperties") || needle.schema.hasOwnProperty("maxProperties")) &&
      isObject(object)
    ) {
      const size = Object.keys(object).length;
      if (size < needle.schema.minProperties) {
        this.throw(`minProperties at '${pathToString(needle.path)}' is ${needle.schema.minProperties}, got ${size}`, needle);
      }
      if (size > needle.schema.maxProperties) {
        this.throw(`maxProperties at '${pathToString(needle.path)}' is ${needle.schema.maxProperties}, got ${size}`, needle);
      }
    }

    const localEvaluatedProperties = new Set([] as string[]);
    let matchCount: number = 0;

    if (needle.schema.hasOwnProperty("properties")) {
      for (let property in needle.schema.properties) {
        const matches = this.parseSubSchema({
          ...needle,
          path: [...needle.path, property],
          schema: needle.schema.properties[property],
        });
        if (matches > 0) matchCount++;
      }
      // defaults may have created the object
      if (object === undefined) object = resolvePath(needle.path, needle.payload);
      // Every present property that passed is evaluated, even with no matches of its own (e.g. an empty object).
      // An absent one never is, whatever its subschema returned.
      const present = isObject(object);
      for (let property in needle.schema.properties) {
        if (present && Object.hasOwn(object, property) && object[property] !== undefined) {
          localEvaluatedProperties.add(prefix + "/" + property);
        }
      }
    }
    // Evaluated properties are recorded in place, so oneOf/anyOf/allOf callers can pass them on to the parent
    for (const property of localEvaluatedProperties) needle.evaluatedProperties.add(property);

    // additionalProperties only recognizes properties declared in the same subschema as itself.
    if (needle.schema.hasOwnProperty("additionalProperties")) {
      matchCount += this.parseAdditionalProperties(
        needle,
        needle.schema.additionalProperties,
        localEvaluatedProperties,
      );
    }

    // unevaluatedProperties keyword is similar to additionalProperties except that it can recognize properties declared in subschemas.
    if (needle.schema.hasOwnProperty("unevaluatedProperties")) {
      matchCount += this.parseAdditionalProperties(
        needle,
        needle.schema.unevaluatedProperties,
        needle.evaluatedProperties,
      );
    }

    // this has to be last
    if (needle.schema.hasOwnProperty("required")) {
      if (object === undefined) object = resolvePath(needle.path, needle.payload);
      // An absent optional object has no required properties to check
      if (object !== undefined || needle.path.length == 0) {
        // Only presence counts. Defaults applied right away are present by now; deferred ones (in oneOf/anyOf
        // branches) must not satisfy required, or every branch with defaults would match.
        const present = isObject(object);
        const missing = needle.schema.required.some(
          (r: string) => !(present && Object.hasOwn(object, r) && object[r] !== undefined),
        );
        if (missing) {
          this.throw(`required properties at '${pathToString(needle.path)}' are '${needle.schema.required}'`, needle);
        }
      }
    }
    return matchCount ? true : false;
  }

  parseList(list: any, needle: SchemaNavigation, breakCondition?: Function) {
    let rounds = 0;
    const defaultsCallbacks: any = [];

    const branches = this.withParentType(this.branches, needle.schema, list);

    // Each branch records evaluated properties in its own layer, merged only if the branch matches
    const evaluated: Array<EvaluatedProperties> = [];
    for (const branch of branches) {
      const evaluatedProperties = needle.evaluatedProperties.layer();
      try {
        this.parseSubSchema({
          ...needle,
          schema: branch,
          evaluatedProperties,
          carryProperties: false,
          absorvErrors: true,
          deferredApplyDefaults: true,
        });
        rounds++;
        evaluated.push(evaluatedProperties);
        if (breakCondition && breakCondition(rounds)) break;
        defaultsCallbacks.push(...needle.defaultsCallbacks);
        needle.defaultsCallbacks = [];
      } catch (e: any) {
        needle.errors.add(e.message as string);
        needle.defaultsCallbacks = [];
      }
    }
    for (const callback of defaultsCallbacks) callback();
    needle.defaultsCallbacks = [];
    for (const layer of evaluated) layer.merge();
    return rounds;
  }

  // Parses a JSON Schema sub-schema object - reentrant
  parseSubSchema(needle: SchemaNavigation): number {
    if (needle.schema == undefined) {
      this.throw(`No schema for path '${pathToString(needle.path)}'`, needle);
    }

    // The false schema doesn't allow any value
    if (needle.schema === false) {
      if (resolvePayload(needle.path, needle.payload).resolvedObject !== undefined) {
        this.throw(`'${pathToString(needle.path)}' not allowed`, needle);
      }
      return 0;
    }

    // https://json-schema.org/understanding-json-schema/reference/combining#not
    if (needle.schema.hasOwnProperty("not")) {
      let pass = false;
      try {
        this.parseSubSchema({
          ...needle,
          schema: needle.schema.not,
          // not doesn't evaluate properties
          evaluatedProperties: needle.evaluatedProperties.layer(),
        });
      } catch (e: any) {
        pass = true;
      }
      if (pass == false) {
        this.throw(`not at '${pathToString(needle.path)}' not met`, needle);
      }
    }

    // To validate against oneOf, the given data must be valid against exactly one of the given subschemas.
    if (needle.schema.hasOwnProperty("oneOf")) {
      // An absent property has nothing to match against, it only takes the schema's own default
      if (needle.path.length > 0 && !this.isPresent(needle)) {
        this.applyDefault(needle);
        return 0;
      }
      const rounds = this.parseList(needle.schema.oneOf, needle, (r: number) => r !== 1);
      if (rounds !== 1) {
        this.throw(`oneOf at '${pathToString(needle.path)}' not met, ${rounds} matches found`, needle);
      }
      return this.parseRest(needle, "oneOf");
    }

    // To validate against anyOf, the given data must be valid against any (one or more) of the given subschemas.
    if (needle.schema.hasOwnProperty("anyOf")) {
      // An absent property has nothing to match against, it only takes the schema's own default
      if (needle.path.length > 0 && !this.isPresent(needle)) {
        this.applyDefault(needle);
        return 0;
      }
      if (this.parseList(needle.schema.anyOf, needle, (r: number) => r !== 0) === 0) {
        if (needle.path.length == 0 || this.isPresent(needle)) {
          this.throw(`anyOf at '${pathToString(needle.path)}' not met`, needle);
        }
        return 0;
      }
      return this.parseRest(needle, "anyOf");
    }

    // To validate against allOf, the given data must be valid against all of the given subschemas.
    if (needle.schema.hasOwnProperty("allOf")) {
      const entries = this.withParentType(this.allOfs, needle.schema, needle.schema.allOf);
      try {
        // Each entry only sees the properties evaluated before the allOf, results are combined once all pass
        const evaluated: Array<EvaluatedProperties> = [];
        for (const entry of entries) {
          const evaluatedProperties = needle.evaluatedProperties.layer();
          this.parseSubSchema({
            ...needle,
            schema: entry,
            evaluatedProperties,
            carryProperties: true,
          });
          evaluated.push(evaluatedProperties);
        }
        for (const layer of evaluated) layer.merge();
      } catch (e: any) {
        if (needle.path.length == 0 || this.isPresent(needle)) {
          throw e;
        }
        needle.errors.add(e.message as string);
        return 0;
      }
    }

    let { metadata, resolvedObject } = resolvePayload(needle.path, needle.payload);

    // An absent array or object takes its default, which is validated and filled in like a present value
    if (
      resolvedObject === undefined &&
      needle.path.length > 0 &&
      (needle.schema.type === "array" || needle.schema.type === "object" || needle.schema.properties) &&
      this.options.applyDefaults === true &&
      needle.schema.hasOwnProperty("default")
    ) {
      if (needle.deferredApplyDefaults === true) {
        // Validated now on a copy, inserted later if this branch is the one chosen
        this.applyDefault(needle, this.validateDefault(needle));
        return 0;
      }
      this.applyDefault(needle);
      ({ metadata, resolvedObject } = resolvePayload(needle.path, needle.payload));
    }

    // array, but object is not binary
    if (needle.schema.type === "array" && !metadata.types.has("binary") && !metadata.types.has("string")) {
      if (resolvedObject !== undefined && !metadata.types.has("array")) {
        this.throwTypeMismatch(needle, metadata.types);
      }
      // Without items, any item is allowed
      if (needle.schema.items === undefined) return resolvedObject !== undefined ? 1 : 0;
      let matched = 0;
      for (let item in resolvedObject) {
        matched += this.parseSubSchema({
          ...needle,
          path: [...needle.path, item],
          schema: needle.schema.items,
        });
      }
      return matched;
    } else if (needle.schema.type === "object" || needle.schema.properties) {
      if (needle.schema.type === "object" && resolvedObject !== undefined && !metadata.types.has("object")) {
        this.throwTypeMismatch(needle, metadata.types);
      }
      // An absent optional object is only created by its properties' defaults if they meet its required keys
      if (resolvedObject === undefined && needle.path.length > 0 && !this.defaultsCreate(needle)) {
        return 0;
      }
      return this.parseObject(needle) ? 1 : 0;
    } else if (resolvedObject !== undefined) {
      // This has to be before type checking
      if (needle.schema.hasOwnProperty("const")) {
        if (resolvedObject !== needle.schema.const) {
          this.throw(
            `const ${resolvedObject} doesn't match ${needle.schema.const} at '${pathToString(needle.path)}'`,
            needle,
          );
        } else {
          // You can use const even without a type, to accept values of different types.
          // If that's the case, then skip type checking below
          if (needle.schema.type == undefined) return 1;
        }
      }
      // This has to be before type checking
      if (needle.schema.hasOwnProperty("enum")) {
        if (Array.isArray(needle.schema.enum)) {
          if (!needle.schema.enum.includes(resolvedObject)) {
            this.throw(
              `enum ${resolvedObject} not in ${needle.schema.enum.join(",")} at '${pathToString(needle.path)}'`,
              needle,
            );
          } else {
            // You can use enum even without a type, to accept values of different types.
            // If that's the case, then skip type checking below
            if (needle.schema.type == undefined) return 1;
          }
        } else {
          this.throw(`enum should be an array at '${pathToString(needle.path)}'`, needle);
        }
      }
      // This has to be after handling enum
      if (needle.schema.hasOwnProperty("type") && !metadata.types.has(needle.schema.type)) {
        this.throwTypeMismatch(needle, metadata.types);
      }
      /* If property === true, then it's declared validated no matter what the value is */
      if (needle.schema !== true) {
        /* String and number keywords apply to values of that type, with or without a schema type */
        switch (metadata.types.has("string") ? "string" : metadata.types.has("number") ? "number" : undefined) {
          case "string":
            if (needle.schema.hasOwnProperty("maxLength") && metadata.size > needle.schema.maxLength) {
              this.throw(`Length of '${pathToString(needle.path)}' must be <= ${needle.schema.maxLength}`, needle);
            }
            if (needle.schema.hasOwnProperty("minLength") && metadata.size < needle.schema.minLength) {
              this.throw(
                `Length of '${pathToString(needle.path)}' must be >= ${needle.schema.minLength} not met`,
                needle,
              );
            }
            break;
          case "number":
            if (needle.schema.hasOwnProperty("minimum") && resolvedObject < needle.schema.minimum) {
              this.throw(`'${pathToString(needle.path)}' must be >= ${needle.schema.minimum}`, needle);
            }
            if (needle.schema.hasOwnProperty("exclusiveMinimum") && resolvedObject <= needle.schema.exclusiveMinimum) {
              this.throw(`'${pathToString(needle.path)}' must be > ${needle.schema.exclusiveMinimum}`, needle);
            }
            if (needle.schema.hasOwnProperty("maximum") && resolvedObject > needle.schema.maximum) {
              this.throw(`'${pathToString(needle.path)}' must be <= ${needle.schema.maximum}`, needle);
            }
            if (needle.schema.hasOwnProperty("exclusiveMaximum") && resolvedObject >= needle.schema.exclusiveMaximum) {
              this.throw(`'${pathToString(needle.path)}' must be < ${needle.schema.exclusiveMaximum}`, needle);
            }
            // `%` alone rejects decimals (0.05 % 0.01 isn't 0), so a whole quotient also counts, as in AJV
            if (
              needle.schema.hasOwnProperty("multipleOf") &&
              resolvedObject % needle.schema.multipleOf !== 0 &&
              !Number.isInteger(resolvedObject / needle.schema.multipleOf)
            ) {
              this.throw(`'${pathToString(needle.path)}' must be multiple of ${needle.schema.multipleOf}`, needle);
            }
            break;
        }
      }
      if (needle.schema.hasOwnProperty("pattern")) {
        let passes = false;
        try {
          if (new RegExp(needle.schema.pattern).test(resolvedObject)) passes = true;
        } catch (e) {}
        if (!passes) this.throw(`'${pathToString(needle.path)}' failed test ${needle.schema.pattern} patttern`, needle);
      }

      if (needle.carryProperties) {
        needle.evaluatedProperties.add(pathToString(needle.path));
      }
      return 1;
    }
    this.applyDefault(needle);
    return 0;
  }

  // Whether the defaults of an absent object's properties create it: only when they meet all its required keys
  private defaultsCreate(needle: SchemaNavigation): boolean {
    if (this.options.applyDefaults !== true) return false;
    const { properties, required } = needle.schema;
    return (required ?? []).every(
      (key: string) => properties?.[key] !== null && typeof properties?.[key] == "object" && "default" in properties[key],
    );
  }

  // Validates a copy of the schema's default as if it were present, filling in its own defaults, and returns it
  private validateDefault(needle: SchemaNavigation): any {
    const payload: any = {};
    let target = payload;
    for (let i = 0; i < needle.path.length - 1; i++) target = target[needle.path[i]] = {};
    target[needle.path[needle.path.length - 1]] = structuredClone(needle.schema.default);
    this.parseSubSchema({
      ...needle,
      payload,
      evaluatedProperties: new EvaluatedProperties(),
      defaultsCallbacks: [],
      deferredApplyDefaults: false,
    });
    return target[needle.path[needle.path.length - 1]];
  }

  // Sets a default (the schema's, unless given) at the needle's path, returns false if there's no default to apply
  applyDefault(needle: SchemaNavigation, value: any = needle.schema.default): boolean {
    if (this.options.applyDefaults !== true || !needle.schema.hasOwnProperty("default")) return false;
    const applyDefaults = () => {
      if (needle.path.length == 0) return;
      const last = needle.path.length - 1;
      let target = needle.payload;
      // create objects as needed along the path, if they don't exist, so we can apply defaults at the end
      for (let i = 0; i < last; i++) {
        if (target[needle.path[i]] === undefined) target[needle.path[i]] = {};
        target = target[needle.path[i]];
        if (target === null || typeof target !== "object") return;
      }
      // a deferred default doesn't replace a value set since, e.g. by its parent object's default
      if (target[needle.path[last]] === undefined) {
        // objects are cloned so payloads never share (and modify) the schema's default
        target[needle.path[last]] = typeof value == "object" && value !== null ? structuredClone(value) : value;
      }
      // defaults add to evaluatedProperties and can meet "required" constraints
      needle.evaluatedProperties.add(pathToString(needle.path));
    };
    if (needle.deferredApplyDefaults === true) {
      needle.defaultsCallbacks.push(applyDefaults);
    } else {
      applyDefaults();
    }
    return true;
  }

  validate(payload: any) {
    const needle: SchemaNavigation = {
      errors: new Set(),
      defaultsCallbacks: [],
      evaluatedProperties: new EvaluatedProperties(),
      path: [],
      schema: this.schema,
      payload,
    };
    this.parseSubSchema(needle);
    return true;
  }
}
