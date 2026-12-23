import { X509Certificate } from 'crypto';
import { describe, expect, it } from 'vitest';
import {
  APPLE_ROOT_CA_G3_BASE64,
  APPLE_ROOT_CA_G3_SHA256,
  appleRootCertificate,
  loadRootCertificate,
} from './appleRootCertificate';

describe('the committed Apple root certificate', () => {
  it('is Apple Root CA - G3, by its own fingerprint and subject', () => {
    const cert = new X509Certificate(appleRootCertificate());
    expect(cert.fingerprint256.replaceAll(':', '').toLowerCase()).toBe(APPLE_ROOT_CA_G3_SHA256);
    // Written out again, so changing the constant AND the bytes together is still caught here.
    expect(cert.fingerprint256).toBe(
      '63:34:3A:BF:B8:9A:6A:03:EB:B5:7E:9B:3F:5F:A7:BE:7C:4F:5C:75:6F:30:17:B3:A8:C4:88:C3:65:3E:91:79'
    );
    expect(cert.subject).toContain('CN=Apple Root CA - G3');
    expect(cert.serialNumber).toBe('2DC5FC88D2C54B95');
  });

  it('CONTROL: every single changed byte is refused', () => {
    const der = Buffer.from(APPLE_ROOT_CA_G3_BASE64, 'base64');
    expect(der.length).toBe(583);
    for (let i = 0; i < der.length; i++) {
      const changed = Buffer.from(der);
      changed[i] ^= 0x01;
      expect(() => loadRootCertificate(changed.toString('base64'), APPLE_ROOT_CA_G3_SHA256)).toThrow(/fingerprint mismatch/);
    }
  });
});
