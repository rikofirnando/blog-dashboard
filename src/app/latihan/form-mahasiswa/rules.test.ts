import { describe, it, expect } from "vitest";
import { address, age, empty, example, fileError, receipt, validate, type Values } from "./rules";

const t = (id: string) => id;
const now = new Date(2026, 11, 21);
function check(fields: Partial<Values>, bug = false) {
  return validate({ ...example(), ...fields }, bug, t, now);
}
describe("Form mahasiswa", () => {
  it("blocks empty required fields and missing consent", () => {
    expect(Object.keys(validate(empty, false, t, now))).toHaveLength(12);
    expect(check({ "agree-terms": false })).toHaveProperty("agree-terms");
  });
  it("creates a numbered receipt with empty optionals and no file content", () => {
    const data = { ...example(), "last-name": "", score: "", club: [], notes: "" };
    expect(validate(data, false, t, now)).toEqual({});
    const proof = receipt(data, t);
    expect(proof.number).toMatch(/^REG-2026-\d{4}$/);
    expect(proof.rows.filter(([, v]) => v === "- (dikosongkan)")).toHaveLength(5);
    expect(proof.rows.flat().join(" ")).toContain("contoh.png");
  });
  it.each(["abc", "budi.mahasiswa.com", "a@", "a@b", "a@b..com", "a..b@c.net", "a b@c.com", "a@b.com "])(
    "rejects %s",
    (email) => expect(check({ email }).email).toBeTruthy(),
  );
  it("only bypasses email and future rules in bug mode", () => {
    const value = { email: "example.com", "birth-date": "2027-01-01" };
    expect(check(value, true)).toEqual({});
    expect(Object.keys(check(value))).toEqual(["email", "birth-date"]);
    expect(check({ "birth-date": "2014-01-01" }, true)["birth-date"]).toBeTruthy();
  });
  it("checks birthdays and real calendar dates", () => {
    expect(age("2011-12-21", now)).toBe(15);
    expect(age("2011-12-22", now)).toBe(14);
    expect(check({ "birth-date": "1946-01-01" })).toEqual({});
    for (const date of ["1945-01-01", "2011-12-22", "2004-02-30"])
      expect(check({ "birth-date": date })["birth-date"]).toBeTruthy();
  });
  it("copies home address live only when locked", () => {
    const data = example();
    expect(address({ ...data, "home-address": "Jalan Bunga 11" })).toEqual({
      readOnly: true,
      value: "Jalan Bunga 11",
    });
    expect(address({ ...data, "same-address": false }).readOnly).toBe(false);
    expect(check({ "same-address": false })["domicile-address"]).toBeTruthy();
  });
  it("enforces prefixes and 10–14 digits", () => {
    for (const phone of ["0812345678", "+62812345678901"]) expect(check({ phone })).toEqual({});
    for (const phone of ["081234567", "081234567890123", "0812abc", "08123456789!", "1234567890"])
      expect(check({ phone }).phone).toBeTruthy();
  });
  it("checks names, scores and clubs", () => {
    for (const name of [" ", "123", "A", "a".repeat(51)])
      expect(check({ "first-name": name })["first-name"]).toBeTruthy();
    for (const score of ["0", "99,99", "100.00"]) expect(check({ score })).toEqual({});
    for (const score of ["101", "-1", "9.999"]) expect(check({ score }).score).toBeTruthy();
    expect(check({ club: ["a", "b", "c", "d"] }).club).toBeTruthy();
  });
  it("matches MIME to extension and checks exact byte limit on either upload", () => {
    const pdf = { name: "a.PDF", type: "application/pdf", size: 2097152 };
    expect(fileError(pdf, t)).toBeUndefined();
    for (const bad of [
      { size: 0 },
      { size: 2097153 },
      { name: "a.txt" },
      { name: "a.exe" },
      { name: "a.zip" },
      { type: "image/png" },
    ])
      expect(fileError({ ...pdf, ...bad }, t)).toBeTruthy();
    for (const key of ["file-required", "file-optional"] as const)
      expect(check({ [key]: new File(["x"], "a.exe", { type: "image/jpeg" }) })[key]).toBeTruthy();
  });
});
