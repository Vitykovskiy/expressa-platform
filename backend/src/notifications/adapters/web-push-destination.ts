import { Resolver } from "node:dns/promises";
import type { LookupAddress } from "node:dns";
import { BlockList, isIP, type LookupFunction } from "node:net";
import {
  excludedPushIpv4Subnets,
  excludedPushIpv6Subnets,
  pushIpv6GlobalUnicast,
} from "./web-push-destination.constants";

const excludedAddresses = new BlockList();
const globalIpv6 = new BlockList();

for (const [subnet, prefix] of excludedPushIpv4Subnets) {
  excludedAddresses.addSubnet(subnet, prefix, "ipv4");
}

for (const [subnet, prefix] of excludedPushIpv6Subnets) {
  excludedAddresses.addSubnet(subnet, prefix, "ipv6");
}

globalIpv6.addSubnet(...pushIpv6GlobalUnicast, "ipv6");

export async function resolvePushDestination(
  endpoint: URL,
  signal: AbortSignal,
): Promise<LookupFunction | undefined> {
  if (
    endpoint.protocol !== "https:" ||
    endpoint.username ||
    endpoint.password
  ) {
    throw new Error("Invalid push destination");
  }

  const hostname = endpoint.hostname.startsWith("[")
    ? endpoint.hostname.slice(1, -1)
    : endpoint.hostname;
  const literalFamily = isIP(hostname);

  // Для IP-литералов Node пропускает lookup, поэтому проверяем сам адрес.
  if (literalFamily !== 0) {
    if (!isPublicAddress({ address: hostname, family: literalFamily })) {
      throw new Error("Push destination is not public");
    }

    return undefined;
  }

  const addresses = await resolvePublicAddresses(hostname, signal);

  return (name, options, callback) => {
    const requestedFamily = options.family;
    const candidates = addresses.filter(
      ({ family }) =>
        !requestedFamily ||
        family === requestedFamily ||
        `IPv${family}` === requestedFamily,
    );
    const first = candidates[0];

    if (name !== hostname || first === undefined) {
      callback(new Error("Push destination has no approved address"), []);

      return;
    }

    if (options.all) {
      callback(null, candidates);
    } else {
      callback(null, first.address, first.family);
    }
  };
}

async function resolvePublicAddresses(
  hostname: string,
  signal: AbortSignal,
): Promise<LookupAddress[]> {
  signal.throwIfAborted();
  const resolver = new Resolver();
  const cancel = () => resolver.cancel();

  signal.addEventListener("abort", cancel, { once: true });

  try {
    const [ipv4, ipv6] = await Promise.allSettled([
      resolver.resolve4(hostname),
      resolver.resolve6(hostname),
    ]);

    signal.throwIfAborted();

    const addresses = [
      ...(ipv4.status === "fulfilled"
        ? ipv4.value.map((address) => ({ address, family: 4 }))
        : []),
      ...(ipv6.status === "fulfilled"
        ? ipv6.value.map((address) => ({ address, family: 6 }))
        : []),
    ].filter(isPublicAddress);

    if (addresses.length === 0) {
      throw new Error("Push destination has no public address");
    }

    return addresses;
  } finally {
    signal.removeEventListener("abort", cancel);
    resolver.cancel();
  }
}

function isPublicAddress({ address, family }: LookupAddress): boolean {
  if (family === 4) {
    return isIP(address) === 4 && !excludedAddresses.check(address, "ipv4");
  }

  return (
    family === 6 &&
    isIP(address) === 6 &&
    globalIpv6.check(address, "ipv6") &&
    !excludedAddresses.check(address, "ipv6")
  );
}
