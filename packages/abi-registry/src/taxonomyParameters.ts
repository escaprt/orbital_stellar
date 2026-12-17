import { decodeScVal } from "./decode.js";
import type { DecodedValue, DecodedValueMap } from "./decode.js";
import type { ParameterMapping, TaxonomyEntry } from "./taxonomy.js";

/** Raw Soroban contract event payload as returned by RPC `getEvents`. */
export type RawTaxonomyEvent = {
  /** Base64-encoded XDR `ScVal` topics. */
  readonly topics: ReadonlyArray<string>;
  /** Base64-encoded XDR `ScVal` data payload. */
  readonly data: string;
};

/** Result of {@link projectTaxonomyParameters}. */
export type ProjectTaxonomyParametersResult =
  { readonly values: Record<string, DecodedValue> } | { readonly error: string };

const NUMERIC_SEGMENT_RE = /^\d+$/;

function isDecodedMap(value: DecodedValue): value is DecodedValueMap {
  if (!Array.isArray(value)) return false;
  return value.every(
    (item) =>
      item !== null &&
      typeof item === "object" &&
      !Array.isArray(item) &&
      "key" in item &&
      "value" in item,
  );
}

function walkDataPath(
  root: DecodedValue,
  path: string,
  paramName: string,
): { value: DecodedValue } | { error: string } {
  const segments = path.split(".");
  let current: DecodedValue = root;

  for (const segment of segments) {
    if (NUMERIC_SEGMENT_RE.test(segment)) {
      const idx = Number(segment);
      if (!Array.isArray(current) || isDecodedMap(current)) {
        return {
          error: `parameter "${paramName}": expected vec at segment "${segment}" in path "${path}"`,
        };
      }
      if (idx < 0 || idx >= current.length) {
        return {
          error: `parameter "${paramName}": vec index ${idx} out of bounds (length ${current.length}) in path "${path}"`,
        };
      }
      current = current[idx]!;
      continue;
    }

    if (isDecodedMap(current)) {
      const found = current.find((entry) => entry.key === segment);
      if (!found) {
        return {
          error: `parameter "${paramName}": missing map key "${segment}" in path "${path}"`,
        };
      }
      current = found.value;
      continue;
    }

    if (current !== null && typeof current === "object" && !Array.isArray(current)) {
      if (!(segment in current)) {
        return {
          error: `parameter "${paramName}": missing key "${segment}" in path "${path}"`,
        };
      }
      current = current[segment]!;
      continue;
    }

    return {
      error: `parameter "${paramName}": cannot traverse segment "${segment}" in path "${path}"`,
    };
  }

  return { value: current };
}

function projectSingleParameter(
  paramName: string,
  mapping: ParameterMapping,
  event: RawTaxonomyEvent,
  getDecodedData: () => { value: DecodedValue } | { error: string },
): { value: DecodedValue } | { error: string } {
  if (mapping.from === "constant") {
    return { value: mapping.value };
  }

  if (mapping.from === "topic") {
    if (mapping.index < 0 || mapping.index >= event.topics.length) {
      return {
        error: `parameter "${paramName}": missing topic index ${mapping.index} (event has ${event.topics.length} topics)`,
      };
    }
    const decoded = decodeScVal(event.topics[mapping.index]);
    if ("error" in decoded) {
      return {
        error: `parameter "${paramName}": failed to decode topic ${mapping.index}: ${decoded.error}`,
      };
    }
    return { value: decoded.value };
  }

  const dataResult = getDecodedData();
  if ("error" in dataResult) {
    return {
      error: `parameter "${paramName}": failed to decode data: ${dataResult.error}`,
    };
  }

  if (!mapping.path) {
    return { value: dataResult.value };
  }

  return walkDataPath(dataResult.value, mapping.path, paramName);
}

/**
 * Projects a matched {@link TaxonomyEntry}'s declared `parameters` from a raw
 * Soroban contract event (`topics` and `data` as base64 XDR strings) into named
 * decoded values.
 *
 * Never throws — any missing topic index, missing map key, out-of-bounds vec
 * index, or malformed XDR returns `{ error: string }` naming the failing
 * parameter rather than a partial or guessed result.
 */
export function projectTaxonomyParameters(
  entry: TaxonomyEntry,
  event: RawTaxonomyEvent,
): ProjectTaxonomyParametersResult {
  try {
    const params = entry.parameters;
    if (!params) {
      return { values: {} };
    }

    let cachedData: { value: DecodedValue } | { error: string } | null = null;
    const getDecodedData = () => {
      if (cachedData === null) {
        const res = decodeScVal(event.data);
        cachedData = "error" in res ? { error: res.error } : { value: res.value };
      }
      return cachedData;
    };

    const values: Record<string, DecodedValue> = {};
    for (const [paramName, mapping] of Object.entries(params)) {
      const projected = projectSingleParameter(paramName, mapping, event, getDecodedData);
      if ("error" in projected) {
        return { error: projected.error };
      }
      values[paramName] = projected.value;
    }

    return { values };
  } catch (err) {
    return {
      error: err instanceof Error ? err.message : String(err),
    };
  }
}
