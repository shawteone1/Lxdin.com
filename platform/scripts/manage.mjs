import { resolve } from "node:path";
import { Store } from "../src/store.mjs";
const command = process.argv[2];
if (!["migrate", "seed", "audit"].includes(command))
  throw Error("Use migrate, seed or audit.");
const store = new Store({
  path: resolve(process.env.LX_DB || "var/lxdin.sqlite"),
  key: process.env.LX_AUDIT_KEY,
});
try {
  const result =
    command === "seed"
      ? store.seed(process.env.LX_SEED_PASSWORD)
      : command === "audit"
        ? store.verifyAudit()
        : { migrated: true, version: 1 };
  console.log(JSON.stringify(result));
} finally {
  store.close();
}
