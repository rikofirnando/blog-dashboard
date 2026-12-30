import { expect, test } from "vitest";
import { sessionDevice } from "./session-device";

test.each([
  ["Mozilla/5.0 (X11; Linux x86_64; rv:162.0) Gecko/20100101 Firefox/162.0", "Firefox 162 · Linux", false],
  ["Mozilla/5.0 (Windows NT 10.0) Chrome/131.0 Safari/537.36 Edg/132.0", "Edge 132 · Windows", false],
  ["Mozilla/5.0 (Linux; Android 14) Chrome/131.0 Mobile Safari/537.36", "Chrome 131 · Android", true],
  ["Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Version/18.0 Mobile Safari/604.1", "Safari 18 · iOS", true],
  ["unknown-client", "", false],
  [null, "", false],
])("summarizes %s without rendering the raw agent as the device name", (agent, label, mobile) => {
  expect(sessionDevice(agent)).toEqual({ label, mobile });
});
