import { createHash } from 'crypto';

/**
 * Apple Root CA - G3, the root that signs App Store transactions.
 *
 * Source: https://www.apple.com/certificateauthority/AppleRootCA-G3.cer
 * (583 bytes DER, serial 2DC5FC88D2C54B95, valid 2014-04-30 to 2039-04-30),
 * downloaded 2026-12-23. This is a public certificate, not a key.
 *
 * Whoever can change these bytes can decide whose signature grants PRO, so the
 * certificate is loaded only through loadRootCertificate, which refuses it
 * unless it matches the fingerprint written separately below.
 */
export const APPLE_ROOT_CA_G3_BASE64 =
  'MIICQzCCAcmgAwIBAgIILcX8iNLFS5UwCgYIKoZIzj0EAwMwZzEbMBkGA1UEAwwSQXBwbGUgUm9v' +
  'dCBDQSAtIEczMSYwJAYDVQQLDB1BcHBsZSBDZXJ0aWZpY2F0aW9uIEF1dGhvcml0eTETMBEGA1UE' +
  'CgwKQXBwbGUgSW5jLjELMAkGA1UEBhMCVVMwHhcNMTQwNDMwMTgxOTA2WhcNMzkwNDMwMTgxOTA2' +
  'WjBnMRswGQYDVQQDDBJBcHBsZSBSb290IENBIC0gRzMxJjAkBgNVBAsMHUFwcGxlIENlcnRpZmlj' +
  'YXRpb24gQXV0aG9yaXR5MRMwEQYDVQQKDApBcHBsZSBJbmMuMQswCQYDVQQGEwJVUzB2MBAGByqG' +
  'SM49AgEGBSuBBAAiA2IABJjpLz1AcqTtkyJygRMc3RCV8cWjTnHcFBbZDuWmBSp3ZHtfTjjTuxxE' +
  'tX/1H7YyYl3J6YRbTzBPEVoA/VhYDKX1DyxNB0cTddqXl5dvMVztK517IDvYuVTZXpmkOlEKMaNC' +
  'MEAwHQYDVR0OBBYEFLuw3qFYM4iapIqZ3r6966/ayySrMA8GA1UdEwEB/wQFMAMBAf8wDgYDVR0P' +
  'AQH/BAQDAgEGMAoGCCqGSM49BAMDA2gAMGUCMQCD6cHEFl4aXTQY2e3v9GwOAEZLuN+yRhHFD/3m' +
  'eoyhpmvOwgPUnPWTxnS4at+qIxUCMG1mihDK1A3UT82NQz60imOlM27jbdoXt2QfyFMm+YhidDkL' +
  'F1vLUagM6BgD56KyKA==';

/** SHA-256 of the DER bytes, lowercase hex. */
export const APPLE_ROOT_CA_G3_SHA256 = '63343abfb89a6a03ebb57e9b3f5fa7be7c4f5c756f3017b3a8c488c3653e9179';

/** Decode a DER certificate, refusing it unless its SHA-256 matches. */
export function loadRootCertificate(base64: string, expectedSha256: string): Buffer {
  const der = Buffer.from(base64, 'base64');
  const actual = createHash('sha256').update(der).digest('hex');
  if (actual !== expectedSha256) {
    throw new Error(`Root certificate fingerprint mismatch: expected ${expectedSha256}, got ${actual}`);
  }
  return der;
}

export function appleRootCertificate(): Buffer {
  return loadRootCertificate(APPLE_ROOT_CA_G3_BASE64, APPLE_ROOT_CA_G3_SHA256);
}
