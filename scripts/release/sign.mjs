/**
 * release.jsonに署名し、release.json.sig(base64)を作る。
 * release.jsonがbundle.tar.gzのハッシュを含むので、署名は全体を保護する
 *
 * Usage: RELEASE_SIGNING_KEY=<base64のPKCS#8> node scripts/release/sign.mjs <成果物のディレクトリ>
 */
import { createHash, createPrivateKey, createPublicKey, sign, verify } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const [dir] = process.argv.slice(2);
const key = process.env.RELEASE_SIGNING_KEY;
if (!dir) throw new Error("Usage: sign.mjs <dir>");
if (!key) throw new Error("RELEASE_SIGNING_KEY is not set");

const privateKey = createPrivateKey({ key: Buffer.from(key, "base64"), format: "der", type: "pkcs8" });
if (privateKey.asymmetricKeyType !== "ed25519") throw new Error("RELEASE_SIGNING_KEY must be an Ed25519 key");
const publicKey = createPublicKey(privateKey);

const payload = readFileSync(join(dir, "release.json"));
const { bundle } = JSON.parse(payload.toString("utf8"));
const sha256 = createHash("sha256").update(readFileSync(join(dir, "bundle.tar.gz"))).digest("hex");
if (sha256 !== bundle.sha256) throw new Error("bundle.tar.gz does not match release.json");

const signature = sign(null, payload, privateKey);
if (!verify(null, payload, publicKey, signature)) throw new Error("Failed to verify the signature");
writeFileSync(join(dir, "release.json.sig"), signature.toString("base64"));
console.log(`public key: ${publicKey.export({ format: "der", type: "spki" }).toString("base64")}`);
