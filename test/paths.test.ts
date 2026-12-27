import { describe, expect, it } from "vitest"
import { DEFAULT_PATHS, isPublicPath, safeNext } from "../src/paths.js"

describe("safeNext", () => {
  it.each([
    ["/dashboard", "/dashboard"],
    ["/deck?slide=3#notes", "/deck?slide=3#notes"],
    ["/", "/"],
    ["/a/../b", "/b"],
    ["/./b", "/b"],
    ["/docs//page", "/docs//page"],
    ["/search?next=//other.example&q=a%20b", "/search?next=//other.example&q=a%20b"],
    ["/go?to=https://other.example/x#//y", "/go?to=https://other.example/x#//y"],
    ["/caf%C3%A9/a%2Fb/?x=1&x=2#top", "/caf%C3%A9/a%2Fb/?x=1&x=2#top"],
    ["/été", "/%C3%A9t%C3%A9"],
    ["/%5cother.example", "/%5cother.example"],
    ["/%2F/other.example", "/%2F/other.example"],
    ["/?a=1", "/?a=1"],
    ["/#a", "/#a"],
    ["/deck?", "/deck"],
    ["/deck#", "/deck"],
  ])("keeps the same-site path %s", (input, expected) => {
    expect(safeNext(input)).toBe(expected)
  })

  it.each([
    "//evil.example",
    "/\\evil.example",
    "\\\\evil.example",
    "https://evil.example/",
    "http:/evil.example",
    "javascript:alert(1)",
    "evil.example",
    "",
    "/\tevil",
    "/%0d%0aSet-Cookie:x",
    undefined,
    null,
    42,
    ["/dashboard"],
  ])("rejects %j", (input) => {
    const result = safeNext(input)
    expect(result.startsWith("/")).toBe(true)
    expect(result.startsWith("//")).toBe(false)
    if (input !== "/%0d%0aSet-Cookie:x") expect(result).toBe("/")
  })

  it.each([
    "/.//other.example",
    "/..//other.example",
    "/a/..//other.example",
    "/a/b/../..//other.example/x?y=1#z",
    "/%2e//other.example",
    "/%2E%2e//other.example",
    "/.%2e//other.example",
    "/a/%2e%2E//other.example",
    "/././/other.example",
    "/.///other.example",
    "/.//",
    "/.//user@other.example:8080/",
    "/.\\/other.example",
    "/./\\other.example",
    "/.\t//other.example",
    "/.\n//other.example",
    "///other.example",
  ])("falls back when %j does not resolve to a path on this site", (input) => {
    expect(safeNext(input)).toBe("/")
    expect(safeNext(input, DEFAULT_PATHS, "/home")).toBe("/home")
  })

  it("returns a path that a second pass leaves unchanged", () => {
    for (const input of ["/deck?slide=3#notes", "/a/../b", "/docs//page", "/été", "/.//x", "/a/..//x"]) {
      const once = safeNext(input)
      expect(safeNext(once)).toBe(once)
      expect(new URL(once, "https://demo.example").origin).toBe("https://demo.example")
    }
  })

  it("never redirects back into the gate itself", () => {
    expect(safeNext("/access/verify")).toBe("/")
    expect(safeNext("/access/logout")).toBe("/")
    expect(safeNext("/access")).toBe("/")
  })

  it("supports a custom fallback", () => {
    expect(safeNext("//evil", DEFAULT_PATHS, "/home")).toBe("/home")
  })
})

describe("isPublicPath", () => {
  const options = { paths: DEFAULT_PATHS, allow: ["/og", "/api/health", /^\/press\//], publicMetadataImages: true }

  it.each([
    "/_next/static/chunk.js",
    "/access",
    "/access/",
    "/access/verify",
    "/access/logout",
    "/favicon.ico",
    "/robots.txt",
    "/opengraph-image",
    "/opengraph-image.png",
    "/twitter-image",
    "/icon",
    "/icon.svg",
    "/apple-icon.png",
    "/opengraph-image/",
    "/og",
    "/og/cover",
    "/api/health",
    "/press/kit",
  ])("treats %s as public", (path) => {
    expect(isPublicPath(path, options)).toBe(true)
  })

  it.each([
    "/",
    "/dashboard",
    "/access-denied",
    "/access/other",
    "/ogre",
    "/api/healthy",
    "/api/secret",
    "/iconography",
    "/press",
    "/_nextish",
    "/%5Fnext/static/x.js",
    "/blog/opengraph-image-1a2b3c",
    "/blog/opengraph-image",
    "/icon1.png",
    "/icon/small",
    "/icon.txt",
    "/files/report.png",
    "/files/icon",
    "/files/icon.png",
    "/api/export/q3.txt",
    "/api/export/twitter-image",
  ])("gates %s", (path) => {
    expect(isPublicPath(path, options)).toBe(false)
  })

  it("can keep metadata images behind the wall", () => {
    expect(isPublicPath("/opengraph-image", { ...options, publicMetadataImages: false })).toBe(false)
    expect(isPublicPath("/icon.png", { ...options, publicMetadataImages: false })).toBe(false)
  })

  it("takes an explicit list of exact metadata image paths", () => {
    const custom = { ...options, publicMetadataImages: ["/blog/opengraph-image", "press/icon.png/"] }
    expect(isPublicPath("/blog/opengraph-image", custom)).toBe(true)
    expect(isPublicPath("/press/icon.png", custom)).toBe(true)
    expect(isPublicPath("/blog/opengraph-image/1", custom)).toBe(false)
    expect(isPublicPath("/opengraph-image", custom)).toBe(false)
    expect(isPublicPath("/opengraph-image", { paths: DEFAULT_PATHS, allow: [] })).toBe(true)
  })

  it("treats an allow entry of / as the home page only", () => {
    const home = { ...options, allow: ["/"] }
    expect(isPublicPath("/", home)).toBe(true)
    expect(isPublicPath("/dashboard", home)).toBe(false)
  })
})
