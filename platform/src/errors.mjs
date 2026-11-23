export class AppError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}
export const fail = (status, code, message) => {
  throw new AppError(status, code, message);
};
export function object(value, keys) {
  if (
    !value ||
    typeof value !== "object" ||
    Array.isArray(value) ||
    Object.keys(value).some((k) => !keys.includes(k))
  )
    fail(400, "invalid_input", "Unexpected or invalid fields.");
  return value;
}
export function choice(value, allowed) {
  if (!allowed.includes(value))
    fail(400, "invalid_input", "Choose a supported value.");
  return value;
}
export const scopes = ["verification_status", "age_band", "eligibility"];
export const purposes = [
  "club_registration",
  "age_band_check",
  "participation_eligibility",
];
export const scenarios = [
  "pending",
  "verified",
  "rejected",
  "expired",
  "revoked",
  "unavailable",
];
export function scopeList(value, allowed = scopes) {
  if (
    !Array.isArray(value) ||
    !value.length ||
    value.length > 3 ||
    new Set(value).size !== value.length ||
    !value.includes("verification_status") ||
    value.some((s) => !allowed.includes(s))
  )
    fail(400, "invalid_scope", "Select status and only permitted scopes.");
  return value;
}
