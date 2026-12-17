import { describe, expect, it } from "vitest";
import { getOperatorStore, WORKER_DATA_IS_DEMO } from "@/lib/workers";

describe("worker scorecards demo flag (#1460)", () => {
  it("exports WORKER_DATA_IS_DEMO as true while seedOperators() supplies demo data", () => {
    expect(WORKER_DATA_IS_DEMO).toBe(true);
    expect(getOperatorStore().operatorIds().length).toBeGreaterThan(0);
  });
});
