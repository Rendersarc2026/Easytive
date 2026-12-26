import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { getLocal, putLocal } from "./media-local.ts";

const KEY = "uploads/2026/09335fcd-bd75-41a4-8d99-de9b6664d554.mp4";
let dir: string;
before(async () => {
  dir = await mkdtemp(path.join(tmpdir(), "media-"));
  await putLocal(dir, KEY, new TextEncoder().encode("0123456789"));
});
after(() => rm(dir, { recursive: true }));

test("a stored file comes back whole", async () => {
  const res = await getLocal(dir, KEY);
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("content-length"), "10");
  assert.equal(await res.text(), "0123456789");
});

test("a missing file is a 404", async () => {
  assert.equal((await getLocal(dir, KEY.replace("0933", "0000"))).status, 404);
});

// Safari only plays a video if ranges are answered like this.
for (const [range, text, contentRange] of [
  ["bytes=0-1", "01", "bytes 0-1/10"],
  ["bytes=4-", "456789", "bytes 4-9/10"],
  ["bytes=-3", "789", "bytes 7-9/10"],
  ["bytes=8-99", "89", "bytes 8-9/10"],
]) {
  test(`range ${range}`, async () => {
    const res = await getLocal(dir, KEY, range);
    assert.equal(res.status, 206);
    assert.equal(res.headers.get("content-range"), contentRange);
    assert.equal(res.headers.get("content-length"), String(text.length));
    assert.equal(await res.text(), text);
  });
}

test("a range past the end is a 416", async () => {
  const res = await getLocal(dir, KEY, "bytes=10-");
  assert.equal(res.status, 416);
  assert.equal(res.headers.get("content-range"), "bytes */10");
});
