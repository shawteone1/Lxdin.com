// Provider-neutral adapter v1; local simulator, never a vendor API.
import { createHash } from "node:crypto";
import { scenarios, choice } from "./errors.mjs";
export const contractVersion = "verification-adapter/v1";
export const nsidSimulator = Object.freeze({
  id: "nsid-simulator",
  version: contractVersion,
  submit({ requestId, scenario, scopes, attempt = 1 }) {
    choice(scenario, scenarios);
    if (scenario === "unavailable")
      return {
        kind: "unavailable",
        code: "simulated_unavailable",
        retryable: true,
      };
    const claims =
      scenario === "verified"
        ? Object.fromEntries(
            scopes.map((scope) => [
              scope,
              scope === "verification_status"
                ? "verified"
                : scope === "age_band"
                  ? "synthetic_u16"
                  : "eligible",
            ]),
          )
        : {};
    return {
      kind: "event",
      event: {
        provider: "nsid-simulator",
        adapterVersion: contractVersion,
        eventId:
          "sim-v1-" +
          createHash("sha256")
            .update(requestId + ":" + scenario)
            .digest("hex"),
        requestId,
        status: scenario,
        claims,
      },
    };
  },
});
