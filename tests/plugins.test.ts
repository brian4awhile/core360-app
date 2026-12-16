import { describe, expect, it } from "vitest";
import { detectSource, parseDesignUrl, parseSqft } from "../src/lib/plugins";

describe("design plug-in links", () => {
  it("detects Polycam and SketchUp hosts", () => {
    expect(detectSource("https://poly.cam/capture/abc123")).toBe("POLYCAM");
    expect(detectSource("https://app.sketchup.com/share/tc/x")).toBe("SKETCHUP");
    expect(detectSource("https://web.connect.trimble.com/projects/1")).toBe("SKETCHUP");
    expect(detectSource("https://drive.google.com/file/d/1")).toBe("OTHER");
    expect(detectSource("https://notpoly.cam.evil.com/x")).toBe("OTHER");
  });
  it("accepts only https links", () => {
    expect(parseDesignUrl(" https://poly.cam/capture/a ")).toEqual({ url: "https://poly.cam/capture/a" });
    expect("error" in parseDesignUrl("http://poly.cam/x")).toBe(true);
    expect("error" in parseDesignUrl("javascript:alert(1)")).toBe(true);
    expect("error" in parseDesignUrl("poly.cam/x")).toBe(true);
    expect("error" in parseDesignUrl("")).toBe(true);
  });
  it("reads square feet", () => {
    expect(parseSqft("2,450")).toBe(2450);
    expect(parseSqft("2450.6 sf")).toBe(2451);
    expect(parseSqft("1800 sq ft")).toBe(1800);
    expect(parseSqft("")).toBeNull();
    expect(parseSqft("-5")).toBeNull();
    expect(parseSqft("abc")).toBeNull();
  });
});
