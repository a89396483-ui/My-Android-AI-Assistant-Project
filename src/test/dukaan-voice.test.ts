import { describe, expect, it } from "vitest";
import { parseSpokenAmount } from "@/lib/dukaan-voice";

describe("spoken amount parser", () => {
  it.each([
    ["paanch hazaar", "5000"],
    ["پانچ ہزار", "5000"],
    ["पाँच हजार", "5000"],
    ["do hazaar paanch sau", "2500"],
    ["ایک ہزار دو سو", "1200"],
    ["teen lakh pachaas hazaar", "350000"],
    ["one thousand five hundred", "1500"],
    ["Ali ne 2,500 udhar liya", "2500"],
    ["رقم ۵۰۰۰ روپے", "5000"],
    ["रकम ५००० रुपये", "5000"],
  ])("parses %s as %s", (spoken, expected) => {
    expect(parseSpokenAmount(spoken)?.amount).toBe(expected);
  });

  it("returns the spoken amount's position for customer-name extraction", () => {
    const spoken = "Ali ne paanch hazaar ka udhar liya";
    const result = parseSpokenAmount(spoken);
    expect(result?.amount).toBe("5000");
    expect(spoken.slice(0, result!.index)).toBe("Ali ne ");
  });

  it("does not guess when no amount is spoken", () => {
    expect(parseSpokenAmount("Ali ne udhar liya")).toBeNull();
  });
});
