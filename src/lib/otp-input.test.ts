import { expect, it } from "vitest";
import { authPhone } from "./auth-input";
import { gatewayUrl, internationalPhone } from "./otp-input";
import { registrationPasswords } from "./modern-auth";

it("menyamakan target registrasi, login, dan gateway WhatsApp", () => {
  for (const input of ["0812-3456 7890", "+62 812 3456 7890", "6281234567890"]) {
    expect(authPhone.parse(input)).toBe("+6281234567890");
    expect(internationalPhone.parse(input)).toBe("6281234567890");
  }
  for (const input of ["08123", "081abcd5678", "1234567890123456"]) {
    expect(internationalPhone.safeParse(input).success).toBe(false);
  }
});

it("menolak konfigurasi URL invalid sebagai kesalahan validasi", () => {
  for (const url of ["bukan-url", "ftp://gateway.test", "https://name:secret@gateway.test", "https://gateway.test/#token"]) {
    expect(gatewayUrl.safeParse(url).success).toBe(false);
  }
  expect(gatewayUrl.parse("http://gateway.test:3000")).toBe("http://gateway.test:3000");
});

it("mempertahankan spasi kata sandi dan memvalidasi batas serta konfirmasi", () => {
  const valid = { password: " Ab12345 ", confirmPassword: " Ab12345 " };
  expect(registrationPasswords.parse(valid)).toEqual(valid);
  expect(registrationPasswords.safeParse({ ...valid, confirmPassword: valid.password.trim() }).success).toBe(false);
  for (const password of ["abc", "abcdefgh", "12345678", "a1" + "x".repeat(127)]) {
    expect(registrationPasswords.safeParse({ password, confirmPassword: password }).success).toBe(false);
  }
});
