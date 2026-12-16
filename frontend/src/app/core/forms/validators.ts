import { AbstractControl, ValidationErrors } from '@angular/forms';

/** Largest money amount the API accepts (numeric(16,2)). */
export const MAX_AMOUNT = 9_999_999_999_999.99;

/** At most two decimal places (money). Works on cents to avoid 0.1 + 0.2 style float noise. */
export function maxTwoDecimals(control: AbstractControl): ValidationErrors | null {
  const value = control.value;
  if (typeof value !== 'number' || Number.isNaN(value)) return null;
  const cents = value * 100;
  return Math.abs(cents - Math.round(cents)) < 1e-6 ? null : { decimals: true };
}

/** The API rejects dates before 2000. */
export function notBeforeYear2000(control: AbstractControl): ValidationErrors | null {
  const value = control.value;
  return typeof value === 'string' && value !== '' && value < '2000-01-01' ? { tooOld: true } : null;
}
