import { describe, it, expect, beforeEach } from "vitest";
import { extractErrorMessage } from "../error";

const coded = {
  response: {
    data: {
      detail: {
        code: "income_fully_committed",
        message: "English fallback",
        params: { month: "2026-12", committed: "400000.00", income: "400000.00", left: "0.00" },
      },
    },
  },
};

describe("extractErrorMessage", () => {
  beforeEach(() => localStorage.clear());

  it("translates a coded API error into French", () => {
    localStorage.setItem("fintrack-language", "fr");
    const message = extractErrorMessage(coded, "fallback");
    expect(message).toContain("Revenu insuffisant pour 2026-12");
    expect(message).toContain("400000.00 sur 400000.00 (0.00 restants)");
  });

  it("translates it into English", () => {
    localStorage.setItem("fintrack-language", "en");
    expect(extractErrorMessage(coded, "fallback")).toContain("Not enough income left for 2026-12");
  });

  it("falls back to the API's own message for an unknown code", () => {
    const unknown = { response: { data: { detail: { code: "something_new", message: "API says no" } } } };
    expect(extractErrorMessage(unknown, "fallback")).toBe("API says no");
  });

  it("still handles plain string errors and the fallback", () => {
    expect(extractErrorMessage({ response: { data: { detail: "Plain" } } }, "fallback")).toBe("Plain");
    expect(extractErrorMessage({}, "fallback")).toBe("fallback");
  });
});
