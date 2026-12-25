import "server-only";
import { lookup } from "node:dns/promises";
import { BlockList, isIP } from "node:net";

const reserved = new BlockList();
for (const [address, prefix] of [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8],
  ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.0.2.0", 24],
  ["192.88.99.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["198.51.100.0", 24],
  ["203.0.113.0", 24], ["224.0.0.0", 4], ["240.0.0.0", 4],
] as const) reserved.addSubnet(address, prefix, "ipv4");
reserved.addSubnet("2001::", 23, "ipv6");
reserved.addSubnet("2001:db8::", 32, "ipv6");
reserved.addSubnet("2002::", 16, "ipv6");
reserved.addSubnet("3fff::", 20, "ipv6");
const globalV6 = new BlockList();
globalV6.addSubnet("2000::", 3, "ipv6");

export async function publicAddress(hostname: string) {
  const host = hostname.replace(/^\[|\]$/g, "");
  const literal = isIP(host);
  let timeout: ReturnType<typeof setTimeout> | undefined;
  try {
    const addresses = literal ? [{ address: host, family: literal }] : await Promise.race([
      lookup(host, { all: true }),
      new Promise<never>((_, reject) => { timeout = setTimeout(() => reject(new Error("DNS timeout")), 2000); }),
    ]);
    if (!addresses.length || addresses.some(({ address, family }) => family === 4
      ? reserved.check(address, "ipv4")
      : family !== 6 || !globalV6.check(address, "ipv6") || reserved.check(address, "ipv6"))) {
      throw new Error("Non-public delivery address");
    }
    return addresses[0];
  } finally {
    clearTimeout(timeout);
  }
}
