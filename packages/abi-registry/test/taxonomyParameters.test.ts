import { describe, expect, it } from "vitest";
import { Address, Keypair, xdr } from "@stellar/stellar-sdk";
import { SEP41_TAXONOMY, projectTaxonomyParameters } from "../src/index.js";
import type { TaxonomyEntry } from "../src/taxonomy.js";

// Real mainnet Comet POOL/swap (tx 7d976f0ea12b731d7a83254e77e2b9660885c30a3d20ecdf4f1f584046b17999)
const COMET_SWAP_EVENT = {
  topics: ["AAAADwAAAARQT09M", "AAAADwAAAARzd2Fw"],
  data: "AAAAEQAAAAEAAAAFAAAADwAAAAZjYWxsZXIAAAAAABIAAAAB+j/o/AmP2jb0c8wpq5ZXXJKlCu0gsnF7SsD40hhwBNIAAAAPAAAAD3Rva2VuX2Ftb3VudF9pbgAAAAAKAAAAAAAAAAAAAAAAAACAOwAAAA8AAAAQdG9rZW5fYW1vdW50X291dAAAAAoAAAAAAAAAAAAAAAAAjy1UAAAADwAAAAh0b2tlbl9pbgAAABIAAAABre/OWa7lKWj3YGHUlMJSW3Vln6QpamX0me8p5WR35JYAAAAPAAAACXRva2VuX291dAAAAAAAABIAAAAB9dY2s8jXzG7hE8SbmuCde2oc7rMwUvMBIanSieZmJ1M=",
};

// Real mainnet Blend supply (tx 9d960bff5f9dd5d28460c511a0387a5b6cdc32b5ddbc2f0149dc958a4e2f2d93)
const BLEND_SUPPLY_EVENT = {
  topics: [
    "AAAADwAAAAZzdXBwbHkAAA==",
    "AAAAEgAAAAGt785ZruUpaPdgYdSUwlJbdWWfpClqZfSZ7ynlZHfklg==",
    "AAAAEgAAAAHDqzFQg2uWEDj8Pmz0XyfQAsmsz8xqj9ZUxEsr93IBXA==",
  ],
  data: "AAAAEAAAAAEAAAACAAAACgAAAAAAAAAAAAAAAAESD6MAAAAKAAAAAAAAAAAAAAAAAOuf4w==",
};

const COMET_ENTRY: TaxonomyEntry = {
  id: "test-comet-swap",
  version: "1.0.0",
  name: "swap.executed",
  title: "Comet swap",
  description: "Comet pool swap.",
  match: {
    topics: [
      { kind: "symbol", symbol: "POOL" },
      { kind: "symbol", symbol: "swap" },
    ],
    dataShape: "map",
  },
  parameters: {
    amount_in: { from: "data", path: "token_amount_in", type: "i128" },
    amount_out: { from: "data", path: "token_amount_out", type: "i128" },
    protocol: { from: "constant", value: "comet" },
  },
  scope: {
    kind: "contract",
    contractIds: ["CAS3FL6TLZKDGGSISDBWGGPXT3NRR4DYTZD7YOD3HMYO6LTJUVGRVEAM"],
  },
  provenance: {
    submittedBy: "@escaprt",
    submittedAt: "2026-12-17T00:00:00Z",
    sources: [
      "https://stellar.expert/explorer/public/tx/7d976f0ea12b731d7a83254e77e2b9660885c30a3d20ecdf4f1f584046b17999",
    ],
  },
};

const BLEND_ENTRY: TaxonomyEntry = {
  id: "test-blend-supply",
  version: "1.0.0",
  name: "loan.supply.deposited",
  title: "Blend supply",
  description: "Blend pool supply.",
  match: {
    topics: [
      { kind: "symbol", symbol: "supply" },
      { kind: "any", type: "address" },
      { kind: "any", type: "address" },
    ],
    dataShape: "vec",
  },
  parameters: {
    asset: { from: "topic", index: 1, type: "address" },
    account: { from: "topic", index: 2, type: "address" },
    amount: { from: "data", path: "0", type: "i128" },
  },
  scope: {
    kind: "contract",
    contractIds: ["CAJJZSGMMM3PD7N33TAPHGBUGTB43OC73HVIK2L2G6BNGGGYOSSYBXBD"],
  },
  provenance: {
    submittedBy: "@escaprt",
    submittedAt: "2026-12-17T00:00:00Z",
    sources: [
      "https://stellar.expert/explorer/public/tx/9d960bff5f9dd5d28460c511a0387a5b6cdc32b5ddbc2f0149dc958a4e2f2d93",
    ],
  },
};

describe("projectTaxonomyParameters (#1506)", () => {
  it("projects map keys and constants from a real mainnet Comet POOL/swap event", () => {
    const res = projectTaxonomyParameters(COMET_ENTRY, COMET_SWAP_EVENT);
    expect("error" in res).toBe(false);
    if (!("error" in res)) {
      expect(typeof res.values.amount_in).toBe("string");
      expect(typeof res.values.amount_out).toBe("string");
      expect(res.values.protocol).toBe("comet");
    }
  });

  it("projects topics and numeric vec index (path: '0') from a real mainnet Blend supply event", () => {
    const res = projectTaxonomyParameters(BLEND_ENTRY, BLEND_SUPPLY_EVENT);
    expect("error" in res).toBe(false);
    if (!("error" in res)) {
      expect(typeof res.values.asset).toBe("string");
      expect(typeof res.values.account).toBe("string");
      expect(typeof res.values.amount).toBe("string");
    }
  });

  it("projects a SEP41_TAXONOMY transfer with a bare i128 data value", () => {
    const sep41Transfer = SEP41_TAXONOMY.find((e) => e.id === "sep41-transfer")!;
    expect(sep41Transfer).toBeDefined();

    const transferWithParams: TaxonomyEntry = {
      ...sep41Transfer,
      parameters: {
        from: { from: "topic", index: 1, type: "address" },
        to: { from: "topic", index: 2, type: "address" },
        amount: { from: "data", type: "i128" },
      },
    };

    const from = Keypair.random().publicKey();
    const to = Keypair.random().publicKey();
    const amountVal = xdr.ScVal.scvI128(
      new xdr.Int128Parts({ hi: xdr.Int64.fromString("0"), lo: xdr.Uint64.fromString("1234567") }),
    ).toXDR("base64");

    const res = projectTaxonomyParameters(transferWithParams, {
      topics: [
        xdr.ScVal.scvSymbol("transfer").toXDR("base64"),
        new Address(from).toScVal().toXDR("base64"),
        new Address(to).toScVal().toXDR("base64"),
      ],
      data: amountVal,
    });

    expect("error" in res).toBe(false);
    if (!("error" in res)) {
      expect(res.values.from).toBe(from);
      expect(res.values.to).toBe(to);
      expect(res.values.amount).toBe("1234567");
    }
  });

  it("returns { error } naming the parameter for missing topic index, missing map key, or out-of-bounds vec index", () => {
    const badTopic: TaxonomyEntry = {
      ...BLEND_ENTRY,
      parameters: { missing_slot: { from: "topic", index: 9, type: "address" } },
    };
    const r1 = projectTaxonomyParameters(badTopic, BLEND_SUPPLY_EVENT);
    expect("error" in r1 && r1.error).toContain("missing_slot");

    const badKey: TaxonomyEntry = {
      ...COMET_ENTRY,
      parameters: { nonexistent_field: { from: "data", path: "no_such_key", type: "i128" } },
    };
    const r2 = projectTaxonomyParameters(badKey, COMET_SWAP_EVENT);
    expect("error" in r2 && r2.error).toContain("nonexistent_field");

    const badVec: TaxonomyEntry = {
      ...BLEND_ENTRY,
      parameters: { oob_amount: { from: "data", path: "99", type: "i128" } },
    };
    const r3 = projectTaxonomyParameters(badVec, BLEND_SUPPLY_EVENT);
    expect("error" in r3 && r3.error).toContain("oob_amount");
  });
});
