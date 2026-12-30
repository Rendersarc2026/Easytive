import assert from "node:assert/strict";
import { test } from "node:test";
import { readSettingsForm } from "./settings-form.ts";

const read = (over: Record<string, string> = {}) => {
  const fd = new FormData();
  const base = { freeFrom: "999", charge: "49.50", blockedPincodes: "", codFee: "0", codMax: "5,000", returnDays: "7", stateCode: "32", legalName: "", address: "", gstin: "", email: "", phone: "", invoicePrefix: "et" };
  for (const [k, v] of Object.entries({ ...base, ...over })) fd.set(k, v);
  return readSettingsForm(fd);
};

test("a filled form becomes exact amounts and tidy lists", () => {
  const { body } = read({ blockedPincodes: "682001\r\n695001, 682001", gstin: "32abcde1234f1z5 ", codEnabled: "on" }) as { body: { delivery: object; cod: object; seller: { gstin: string; invoicePrefix: string }; returns: object } };
  assert.deepEqual(body.delivery, { freeFromPaise: 99900, chargePaise: 4950, blockedPincodes: ["682001", "695001"] });
  assert.deepEqual(body.cod, { enabled: true, feePaise: 0, maxOrderPaise: 500000 });
  assert.deepEqual(body.returns, { days: 7, openedAccepted: false, customerPaysReturn: false });
  assert.deepEqual([body.seller.gstin, body.seller.invoicePrefix], ["32ABCDE1234F1Z5", "ET"]);
});

test("mistakes are named, never saved as zero", () => {
  const wrong: Record<string, string>[] = [{ charge: "" }, { charge: "-5" }, { codMax: "200000" }, { blockedPincodes: "68200" }, { returnDays: "91" }, { returnDays: "" }];
  for (const over of wrong) assert.ok("problem" in read(over), JSON.stringify(over));
});
