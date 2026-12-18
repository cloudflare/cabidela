import type { CabidelaOptions } from ".";

export type metaData = {
  types: Set<string>;
  size: number;
  properties: Array<string>;
};

// Evaluated property paths. A layer records its own additions and looks up the rest in its parent, so oneOf/anyOf
// branches and allOf entries are evaluated without copying, and only merged into the parent if they pass.
export class EvaluatedProperties {
  // created on the first add: most layers never record anything
  private own: Set<string> | undefined;
  private merged = false;
  constructor(private parent?: EvaluatedProperties) {}

  has(path: string): boolean {
    return (this.own?.has(path) ?? false) || (this.parent?.has(path) ?? false);
  }

  add(path: string) {
    (this.own ??= new Set()).add(path);
    // e.g. deferred defaults applied after their branch was merged
    if (this.merged) this.parent?.add(path);
    return this;
  }

  layer() {
    return new EvaluatedProperties(this);
  }

  merge() {
    this.merged = true;
    if (this.own) for (const path of this.own) this.parent?.add(path);
  }
}

export type resolvedResponse = {
  metadata: metaData;
  resolvedObject: any;
};

export const includesAll = (arr: Array<any>, values: Array<any>) => {
  return values.every((v) => arr.includes(v));
};

// https://json-schema.org/understanding-json-schema/structuring#dollarref
export const parse$ref = (ref: string) => {
  const parts = ref.split("#");
  return {
    $id: parts[0],
    $path: parts[1].split("/").filter((part: string) => part != ""),
  };
};

// Arrays are concatenated, objects are merged key by key, otherwise source wins
function deepMerge(target: any, source: any): any {
  if (Array.isArray(target) && Array.isArray(source)) return structuredClone([...target, ...source]);
  if (!isObject(target) || !isObject(source)) return structuredClone(source === undefined ? target : source);
  const result: any = {};
  for (const key of new Set([...Object.keys(target), ...Object.keys(source)])) {
    result[key] = Object.hasOwn(source, key) ? deepMerge(target[key], source[key]) : structuredClone(target[key]);
  }
  return result;
}

// A null in the patch removes that key, an object patches the value recursively, anything else is ignored
function deepPatch(target: any, patch: any): any {
  if (!isObject(target) || !isObject(patch)) return structuredClone(target);
  const result: any = {};
  for (const key of Object.keys(target)) {
    if (!Object.hasOwn(patch, key)) result[key] = structuredClone(target[key]);
    else if (patch[key] !== null) result[key] = deepPatch(target[key], patch[key]);
  }
  return result;
}

export const traverseSchema = (options: CabidelaOptions, definitions: any, obj: any) => {
  const ts = (obj: any, cb?: any) => {
    let hits: number;
    if (!obj) return;
    do {
      hits = 0;
      for (const key of Object.keys(obj)) {
        if (typeof obj[key] == "object") {
          ts(obj[key], (value: any) => {
            obj[key] = value;
            hits++;
          });
          if (options.useMerge && key == "$merge") {
            const merge = deepMerge(obj[key].source, obj[key].with);
            if (cb) {
              cb(merge);
            } else {
              // root level
              hits++;
              Object.assign(obj, merge);
              delete obj[key];
            }
          }
          if (options.usePatch && key == "$patch") {
            const merge = deepPatch(obj[key].source, obj[key].with);
            if (cb) {
              cb(merge);
            } else {
              // root level
              hits++;
              Object.assign(obj, merge);
              delete obj[key];
            }
          }
        } else {
          if (key == "$ref") {
            const { $id, $path } = parse$ref(obj[key]);
            const { resolvedObject } = resolvePayload($path, definitions[$id]);
            if (resolvedObject) {
              if (cb) {
                cb(resolvedObject);
              } else {
                // root level
                hits++;
                Object.assign(obj, resolvedObject);
                delete obj[key];
              }
            } else {
              throw new Error(`Could not resolve '${obj[key]}' $ref`);
            }
          }
        }
      }
    } while (obj && hits > 0);
  };
  ts(obj);
};

/* Resolves a path in an object

     obj = {
       prompt: "hello",
       messages: [
         { role: "system", content: "you are a helpful assistant" },
         { role: "user", content: "tell me a joke" },
       ]
     }

     path = ["messages"]
     returns [
       { role: "system", content: "you are a helpful assistant" },
       { role: "user", content: "tell me a joke" },
     ]

     path = ["messages", 1, "role"]
     returns "system"

     path = ["prompt"]
     returns "hello"

     path = ["invalid", "path"]
     returns undefined

  */

// Like resolvePayload, without the metadata
export const resolvePath = (path: Array<string | number>, obj: any): any => {
  let value = obj;
  for (const key of path) {
    if (!value) return undefined;
    value = value[key];
  }
  return value;
};

export const isObject = (value: any) => typeof value == "object" && value !== null && !Array.isArray(value);

export const resolvePayload = (path: Array<string | number>, obj: any): resolvedResponse => {
  let resolvedObject = path.reduce(function (prev, curr) {
    return prev ? prev[curr] : undefined;
  }, obj);

  return { metadata: getMetaData(resolvedObject), resolvedObject };
};

// JSON Pointer notation https://datatracker.ietf.org/doc/html/rfc6901
export const pathToString = (path: Array<string | number>) => {
  if (path.length == 0) return "/";
  let result = "";
  for (const item of path) result += "/" + item;
  return result;
};

// https://json-schema.org/understanding-json-schema/reference/type
export const getMetaData = (value: any): metaData => {
  let size = 0;
  let types: any = new Set([]);
  let properties: any = [];
  if (value === null) {
    types.add("null");
  } else if (typeof value == "string") {
    types.add("string");
    size = value.length;
  } else if (typeof value == "number") {
    size = 1;
    types.add("number");
    if (Number.isInteger(value)) {
      types.add("integer");
    }
  } else if (typeof value == "boolean") {
    types.add("boolean");
    size = 1;
  } else if (Array.isArray(value)) {
    size = value.length;
    types.add("array");
    if (value.find((item) => typeof item !== "number" && typeof item !== "string") == undefined) {
      types.add("binary");
    }
  } else if (typeof value == "object") {
    types.add("object");
    size = Object.keys(value).length;
    properties = Object.keys(value);
  }
  return { types, size, properties };
};
