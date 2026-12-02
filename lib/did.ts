import { generateKeyPairSync } from "node:crypto";

const ALPHABET = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
function base58(bytes: Uint8Array): string {
  let n = BigInt("0x" + Buffer.from(bytes).toString("hex")), out = "";
  const base = BigInt(58);
  while (n > BigInt(0)) { out = ALPHABET[Number(n % base)] + out; n /= base; }
  for (const b of bytes) { if (b) break; out = "1" + out; }
  return out;
}

// A decentralised identifier (did:key) plus a Solana-format address for stablecoin relief.
// shortcut: the private key is thrown away, so this address can receive nothing real.
// Upgrade to a custodial wallet provider (Bridge, Privy, Turnkey) before any real payout.
export function newIdentity() {
  const { publicKey } = generateKeyPairSync("ed25519");
  const raw = publicKey.export({ format: "der", type: "spki" }).subarray(-32);
  return { did: "did:key:z" + base58(Buffer.concat([Buffer.from([0xed, 0x01]), raw])), wallet: base58(raw) };
}
