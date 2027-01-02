import assert from "node:assert/strict";
import { test } from "node:test";
import { localePath, stripLang } from "./config.ts";
import { routeFor } from "./routing.ts";

const COM = "www.easytive.com";
const AE = "www.easytive.ae";
const go = (pathname: string, host = COM, cookie?: string, method = "GET") =>
  routeFor({ pathname, host, cookie, method, arabicHost: AE });

test(".com is English by default: no redirect", () => {
  assert.deepEqual(go("/"), { type: "next" });
  assert.deepEqual(go("/about"), { type: "next" });
});

test(".ae is Arabic by default", () => {
  assert.deepEqual(go("/", AE), { type: "redirect", path: "/ar" });
  assert.deepEqual(go("/journal/some-post", AE), { type: "redirect", path: "/ar/journal/some-post" });
});

test(".ae is recognised without www, with a port and in capitals", () => {
  for (const host of ["easytive.ae", "WWW.Easytive.AE", "www.easytive.ae:443"]) {
    assert.deepEqual(go("/about", host), { type: "redirect", path: "/ar/about" }, host);
  }
});

test("look-alike hosts are not the .ae domain", () => {
  for (const host of ["easytive.ae.example.com", "noteasytive.ae", ""]) assert.equal(go("/", host).type, "next", host);
});

test("without an Arabic domain every host is English by default", () => {
  assert.deepEqual(routeFor({ pathname: "/", host: AE, cookie: undefined, method: "GET", arabicHost: null }), { type: "next" });
});

test("the saved choice wins over the domain", () => {
  assert.deepEqual(go("/about", AE, "en"), { type: "next" });
  assert.deepEqual(go("/", COM, "ar"), { type: "redirect", path: "/ar" });
});

test("a junk cookie is ignored", () => {
  assert.deepEqual(go("/about", AE, "fr"), { type: "redirect", path: "/ar/about" });
  assert.deepEqual(go("/about", COM, "<x>"), { type: "next" });
});

test("/ar addresses are Arabic on both domains, whatever was saved", () => {
  for (const host of [COM, AE]) for (const cookie of [undefined, "en", "ar"]) assert.deepEqual(go("/ar/about", host, cookie), { type: "next" });
});

test("/en addresses save English and drop the prefix", () => {
  assert.deepEqual(go("/en/about", AE), { type: "redirect", path: "/about", save: "en" });
  assert.deepEqual(go("/en", AE, "ar"), { type: "redirect", path: "/", save: "en" });
});

test("words that start like a language are ordinary paths", () => {
  for (const path of ["/enough", "/arabic", "/ar-foo", "/en.html"]) assert.deepEqual(go(path), { type: "next" });
});

test("form and load-more requests are never redirected", () => {
  assert.deepEqual(go("/journal", COM, "ar", "POST"), { type: "next" });
  assert.deepEqual(go("/journal", AE, undefined, "POST"), { type: "next" });
});

test("localePath and stripLang undo each other", () => {
  for (const path of ["/", "/about", "/journal/a-post", "/enough"]) {
    assert.equal(stripLang(localePath("ar", path)), path);
    assert.equal(stripLang(localePath("en", path)), path);
  }
  assert.equal(stripLang("/en/about"), "/about");
  assert.equal(stripLang("/en"), "/");
});
