import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isPrivateAddress, normalizeTarget } from "./ssrf";

describe("isPrivateAddress", () => {
  it("blocks RFC1918, loopback, link-local, CGNAT, and multicast", () => {
    for (const ip of [
      "10.0.0.1",
      "127.0.0.1",
      "0.0.0.0",
      "192.168.1.1",
      "172.16.0.2",
      "172.31.255.1",
      "169.254.169.254",
      "100.64.0.1",
      "224.0.0.1",
    ]) {
      assert.equal(isPrivateAddress(ip), true, ip);
    }
  });

  it("allows public IPv4", () => {
    assert.equal(isPrivateAddress("1.1.1.1"), false);
    assert.equal(isPrivateAddress("8.8.8.8"), false);
    assert.equal(isPrivateAddress("93.184.216.34"), false);
  });

  it("blocks loopback and unique-local IPv6", () => {
    assert.equal(isPrivateAddress("::1"), true);
    assert.equal(isPrivateAddress("fe80::1"), true);
    assert.equal(isPrivateAddress("fc00::1"), true);
    assert.equal(isPrivateAddress("fd12:3456::1"), true);
    assert.equal(isPrivateAddress("::ffff:127.0.0.1"), true);
  });

  it("allows public IPv6", () => {
    assert.equal(isPrivateAddress("2001:4860:4860::8888"), false);
    assert.equal(isPrivateAddress("2606:4700:4700::1111"), false);
  });
});

describe("normalizeTarget", () => {
  it("adds https when the scheme is missing", () => {
    const n = normalizeTarget("example.com");
    assert.equal(n.ok, true);
    assert.equal(n.url?.protocol, "https:");
    assert.equal(n.host, "example.com");
  });

  it("accepts http and custom ports", () => {
    const n = normalizeTarget("http://example.com:8443/health");
    assert.equal(n.ok, true);
    assert.equal(n.url?.port, "8443");
    assert.equal(n.url?.pathname, "/health");
  });

  it("strips embedded credentials", () => {
    const n = normalizeTarget("https://user:pass@example.com/x");
    assert.equal(n.ok, true);
    assert.equal(n.url?.username, "");
    assert.equal(n.url?.password, "");
    assert.equal(n.host, "example.com");
  });

  it("refuses localhost, .local, and private IP literals", () => {
    assert.equal(normalizeTarget("localhost").ok, false);
    assert.equal(normalizeTarget("http://127.0.0.1").ok, false);
    assert.equal(normalizeTarget("http://192.168.0.10").ok, false);
    assert.equal(normalizeTarget("http://169.254.169.254/latest").ok, false);
    assert.equal(normalizeTarget("http://printer.local").ok, false);
  });

  it("refuses non-http schemes and empty input", () => {
    assert.equal(normalizeTarget("").ok, false);
    assert.equal(normalizeTarget("ftp://example.com").ok, false);
    assert.equal(normalizeTarget("file:///etc/passwd").ok, false);
    assert.equal(normalizeTarget("https://").ok, false);
  });
});
