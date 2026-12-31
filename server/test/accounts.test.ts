import { createHash } from "node:crypto";
import { afterAll, describe, expect, test } from "vitest";
import { db, emailedToken, newEmail, outbox, PASSWORD, shopper, signUp } from "./helpers.js";

afterAll(() => db.$disconnect());

const mailTo = (email: string) => outbox.filter((m) => m.to === email);

describe("creating an account", () => {
  test("happens through the emailed link, and signs in", async () => {
    const email = newEmail();
    const { browser, me } = await signUp(shopper(), email);
    expect(me.customer).toEqual({ email, name: "Asha" });
    expect((await browser.get("/me")).body.customer).toEqual({ email, name: "Asha" });
    const row = await db.customer.findUniqueOrThrow({ where: { email } });
    expect(row.passwordHash).toMatch(/^\$argon2id\$/);
  });

  test("the address is matched without regard to capitals or spaces", async () => {
    const { email } = await signUp();
    await shopper().post("/auth/sign-in", { email: `  ${email.toUpperCase()} `, password: PASSWORD }).expect(200);
  });

  test("the answer is the same whether or not the address has an account", async () => {
    const [{ email: known }, unknown] = [await signUp(), newEmail()];
    for (const path of ["/auth/sign-up", "/auth/reset"]) {
      const [a, b] = [await shopper().post(path, { email: known }).expect(202), await shopper().post(path, { email: unknown }).expect(202)];
      expect(a.body).toEqual(b.body);
    }
    // The owner of the address is told, by email.
    expect(mailTo(known).at(-2)!.text).toMatch(/already have an account/i);
    expect(mailTo(unknown).at(-1)!.text).toMatch(/no account/i);
    expect(emailedToken(unknown)).toBe("");
  });

  test("a link works once, and not after it expires", async () => {
    const { email } = await signUp();
    await shopper().post("/auth/password", { token: emailedToken(email), password: PASSWORD, name: "X" }).expect(400);

    const late = newEmail();
    await shopper().post("/auth/sign-up", { email: late });
    const token = emailedToken(late);
    await db.emailLink.update({ where: { tokenHash: createHash("sha256").update(token).digest() }, data: { expiresAt: new Date(Date.now() - 1000) } });
    const res = await shopper().post("/auth/password", { token, password: PASSWORD, name: "X" }).expect(400);
    expect(res.body.error.code).toBe("link_expired");
    expect(await db.customer.findUnique({ where: { email: late } })).toBeNull();
  });

  test("two uses at the same moment make one account", async () => {
    const email = newEmail();
    await shopper().post("/auth/sign-up", { email });
    const token = emailedToken(email);
    const results = await Promise.all([1, 2, 3].map(() => shopper().post("/auth/password", { token, password: PASSWORD, name: "X" })));
    expect(results.map((r) => r.status).sort()).toEqual([200, 400, 400]);
  });

  test("weak passwords, bad addresses and extra fields are refused, and leave the link unused", async () => {
    const email = newEmail();
    await shopper().post("/auth/sign-up", { email });
    const token = emailedToken(email);
    for (const password of ["short", "x".repeat(129)]) await shopper().post("/auth/password", { token, password, name: "X" }).expect(400);
    expect((await shopper().post("/auth/password", { token, password: email, name: "X" }).expect(400)).body.error.code).toBe("password_is_email");
    await shopper().post("/auth/password", { token, password: PASSWORD, name: "X" }).expect(200);
    for (const bad of ["", "nope", "a@b", "a b@test.local"]) await shopper().post("/auth/sign-up", { email: bad }).expect(400);
    await shopper().post("/auth/sign-up", { email, admin: true }).expect(400);
  });

  test("a new account needs a name", async () => {
    const email = newEmail();
    await shopper().post("/auth/sign-up", { email });
    expect((await shopper().post("/auth/password", { token: emailedToken(email), password: PASSWORD }).expect(400)).body.error.code).toBe("name_needed");
    await shopper().post("/auth/password", { token: emailedToken(email), password: PASSWORD, name: "Asha" }).expect(200);
  });
});

describe("signing in", () => {
  test("wrong password and unknown address get the same answer", async () => {
    const { email } = await signUp();
    const [a, b] = [await shopper().post("/auth/sign-in", { email, password: "not the password" }).expect(401), await shopper().post("/auth/sign-in", { email: newEmail(), password: PASSWORD }).expect(401)];
    expect({ ...a.body.error, requestId: 0 }).toEqual({ ...b.body.error, requestId: 0 });
    expect(a.body.error.code).toBe("wrong_details");
  });

  test("guessing at one account is stopped, even from many addresses", async () => {
    const { email } = await signUp();
    const statuses = [];
    for (let i = 0; i < 21; i++) statuses.push((await shopper().post("/auth/sign-in", { email, password: "wrong wrong wrong" })).status);
    expect(statuses.slice(0, 20)).toEqual(Array(20).fill(401));
    expect(statuses[20]).toBe(429);
  }, 20_000);

  test("one address cannot be flooded with emails", async () => {
    const email = newEmail();
    const statuses = [];
    for (let i = 0; i < 6; i++) statuses.push((await shopper().post("/auth/reset", { email })).status);
    expect(statuses).toEqual([202, 202, 202, 202, 202, 429]);
  });

  test("the session is stored hashed and ends when signed out, idle, or expired", async () => {
    const { browser, email } = await signUp();
    const customer = await db.customer.findUniqueOrThrow({ where: { email }, include: { sessions: true } });
    const [session] = customer.sessions;
    expect(session!.tokenHash).toHaveLength(32);
    const signedIn = async () => (await browser.get("/me")).body.customer !== null;
    const set = (data: object) => db.customerSession.update({ where: { tokenHash: session!.tokenHash }, data });
    expect(await signedIn()).toBe(true);
    await set({ lastSeenAt: new Date(Date.now() - 31 * 86_400_000) });
    expect(await signedIn()).toBe(false);
    await set({ lastSeenAt: new Date(), expiresAt: new Date(Date.now() - 1000) });
    expect(await signedIn()).toBe(false);
    await set({ expiresAt: new Date(Date.now() + 86_400_000) });
    expect(await signedIn()).toBe(true);
    await browser.post("/auth/sign-out").expect(200);
    expect((await db.customerSession.findUniqueOrThrow({ where: { tokenHash: session!.tokenHash } })).isActive).toBe(false);
  });

  test("a closed account cannot sign in or be reopened by a link", async () => {
    const { browser, email } = await signUp();
    await db.customer.update({ where: { email }, data: { isActive: false } });
    expect((await browser.get("/me")).body.customer).toBeNull();
    await shopper().post("/auth/sign-in", { email, password: PASSWORD }).expect(401);
    const before = mailTo(email).length;
    await shopper().post("/auth/reset", { email }).expect(202);
    expect(mailTo(email)).toHaveLength(before);
  });
});

describe("a forgotten password", () => {
  test("is replaced through the link; other sessions end, and older links stop working", async () => {
    const { browser: old, email } = await signUp();
    await shopper().post("/auth/reset", { email }).expect(202);
    const first = emailedToken(email);
    await shopper().post("/auth/reset", { email }).expect(202);
    const fresh = shopper();
    const res = await fresh.post("/auth/password", { token: emailedToken(email), password: "another good password" }).expect(200);
    expect(res.body.customer.name).toBe("Asha");
    expect((await old.get("/me")).body.customer).toBeNull();
    await shopper().post("/auth/password", { token: first, password: PASSWORD }).expect(400);
    await shopper().post("/auth/sign-in", { email, password: PASSWORD }).expect(401);
    await shopper().post("/auth/sign-in", { email, password: "another good password" }).expect(200);
  });
});

describe("another website cannot act for a shopper", () => {
  test.each([
    [{ "Sec-Fetch-Site": "cross-site" }, 403],
    [{ "Sec-Fetch-Site": "same-site" }, 403],
    [{ Origin: "https://evil.example" }, 403],
    [{ "Sec-Fetch-Site": "same-origin", Origin: "http://localhost:3999" }, 200],
    [{ Origin: "http://localhost:3000" }, 200],
  ])("%o gives %i", async (headers, status) => {
    const { browser } = await signUp();
    await browser.post("/auth/sign-out").set(headers as Record<string, string>).expect(status);
  });
});

describe("saved addresses", () => {
  const address = { fullName: "Asha Nair", phone: "9876543210", line1: "12 Lake Road", line2: "", city: "Kochi", stateCode: "32", pincode: "682001" };

  test("need an account", async () => {
    await shopper().get("/addresses").expect(401);
    await shopper().post("/addresses", address).expect(401);
  });

  test("the first is the default; the default moves, and passes on when deleted", async () => {
    const { browser } = await signUp();
    const one = (await browser.post("/addresses", address).expect(201)).body.addresses;
    expect(one).toEqual([{ id: expect.any(String), ...address, isDefault: true }]);
    const two = (await browser.post("/addresses", { ...address, city: "Thrissur", isDefault: true }).expect(201)).body.addresses;
    expect(two.map((a: { city: string; isDefault: boolean }) => [a.city, a.isDefault])).toEqual([["Thrissur", true], ["Kochi", false]]);
    const changed = (await browser.put(`/addresses/${one[0].id}`, { ...address, city: "Aluva" }).expect(200)).body.addresses;
    expect(changed.map((a: { city: string }) => a.city)).toEqual(["Thrissur", "Aluva"]);
    const left = (await browser.delete(`/addresses/${two[0].id}`).expect(200)).body.addresses;
    expect(left).toMatchObject([{ city: "Aluva", isDefault: true }]);
    expect((await browser.delete(`/addresses/${one[0].id}`)).body.addresses).toEqual([]);
  });

  test("belong to their owner only", async () => {
    const [{ browser: mine }, { browser: theirs }] = [await signUp(), await signUp()];
    const { id } = (await mine.post("/addresses", address)).body.addresses[0];
    await theirs.put(`/addresses/${id}`, address).expect(404);
    await theirs.delete(`/addresses/${id}`).expect(404);
    expect((await theirs.get("/addresses")).body.addresses).toEqual([]);
    expect((await mine.get("/addresses")).body.addresses).toHaveLength(1);
  });

  test("are checked, and a +91 or 0 in front of the phone number is dropped", async () => {
    const { browser } = await signUp();
    for (const bad of [{ phone: "12345" }, { phone: "5876543210" }, { pincode: "012345" }, { pincode: "6820" }, { stateCode: "99" }, { fullName: "" }, { line1: " " }, { city: "" }]) {
      await browser.post("/addresses", { ...address, ...bad }).expect(400);
    }
    expect((await browser.post("/addresses", { ...address, pincode: "682 001" }).expect(201)).body.addresses[0].pincode).toBe("682001");
    for (const phone of ["+91 98765 43210", "09876543210", "98765-43210"]) {
      expect((await browser.post("/addresses", { ...address, phone }).expect(201)).body.addresses[0].phone).toBe("9876543210");
    }
  });
});

test("the name can be changed", async () => {
  const { browser } = await signUp();
  expect((await browser.put("/account", { name: "Asha Nair" }).expect(200)).body.customer.name).toBe("Asha Nair");
  await browser.put("/account", { name: " " }).expect(400);
  await shopper().put("/account", { name: "X" }).expect(401);
});
