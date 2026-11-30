import fs from 'fs';
import path from 'path';
import os from 'os';
import crypto from 'crypto';
import { execFileSync } from 'child_process';

const CERTS_DIR = path.resolve(process.cwd(), 'data', 'ios_certs');
const CA_KEY_PATH = path.join(CERTS_DIR, 'ra_root_ca.key');
const CA_CERT_PATH = path.join(CERTS_DIR, 'ra_root_ca.crt');
const SIGNER_KEY_PATH = path.join(CERTS_DIR, 'ra_profile_signer.key');
const SIGNER_CERT_PATH = path.join(CERTS_DIR, 'ra_profile_signer.crt');
const SIGNER_EXT_PATH = path.join(CERTS_DIR, 'ra_profile_signer.ext');
const CUSTOM_CERT_PATH = path.join(CERTS_DIR, 'custom_signer.crt');
const CUSTOM_KEY_PATH = path.join(CERTS_DIR, 'custom_signer.key');
const CUSTOM_CHAIN_PATH = path.join(CERTS_DIR, 'custom_chain.crt');
const COOKIE_SECRET_PATH = path.join(CERTS_DIR, 'device_cookie_hmac.key');

export interface IosSigningStatus {
  opensslAvailable: boolean;
  ready: boolean;
  mode: 'custom_ca' | 'ra_local_ca';
  subject: string;
  issuer: string;
  validTo: string;
  fingerprintSha256: string;
  hasCustomChain: boolean;
}

function ensureCertsDir(): void {
  if (!fs.existsSync(CERTS_DIR)) {
    fs.mkdirSync(CERTS_DIR, { recursive: true, mode: 0o700 });
  }
}

export function getPersistentDeviceCookieSecret(): string {
  const envSecret = (process.env.RA_SESSION_SECRET || '').trim();
  if (envSecret.length >= 16) return envSecret;

  ensureCertsDir();
  if (fs.existsSync(COOKIE_SECRET_PATH)) {
    const existing = fs.readFileSync(COOKIE_SECRET_PATH, 'utf8').trim();
    if (existing.length >= 32) return existing;
  }
  const generated = crypto.randomBytes(32).toString('hex');
  fs.writeFileSync(COOKIE_SECRET_PATH, generated, { mode: 0o600 });
  return generated;
}

function hasCustomCertPair(): boolean {
  return fs.existsSync(CUSTOM_CERT_PATH) && fs.existsSync(CUSTOM_KEY_PATH);
}

export function ensureLocalSigningCertificates(): boolean {
  ensureCertsDir();
  if (fs.existsSync(CA_CERT_PATH) && fs.existsSync(SIGNER_CERT_PATH) && fs.existsSync(SIGNER_KEY_PATH)) {
    return true;
  }

  try {
    // 1. Generate Ra Root CA (10-year RSA 2048)
    if (!fs.existsSync(CA_KEY_PATH) || !fs.existsSync(CA_CERT_PATH)) {
      execFileSync(
        'openssl',
        [
          'req',
          '-x509',
          '-newkey',
          'rsa:2048',
          '-nodes',
          '-keyout',
          CA_KEY_PATH,
          '-out',
          CA_CERT_PATH,
          '-days',
          '3650',
          '-subj',
          '/CN=Ra Persistent AI Root CA/O=Ra Persistent AI/OU=iOS Device Trust',
          '-addext',
          'basicConstraints=critical,CA:TRUE',
          '-addext',
          'keyUsage=critical,keyCertSign,cRLSign',
        ],
        { stdio: 'pipe' }
      );
      fs.chmodSync(CA_KEY_PATH, 0o600);
    }

    // 2. Generate Profile Signer CSR + X509 cert signed by Ra Root CA
    const csrPath = path.join(CERTS_DIR, 'ra_profile_signer.csr');
    execFileSync(
      'openssl',
      [
        'req',
        '-new',
        '-newkey',
        'rsa:2048',
        '-nodes',
        '-keyout',
        SIGNER_KEY_PATH,
        '-out',
        csrPath,
        '-subj',
        '/CN=Ra iPhone Profile Signer/O=Ra Persistent AI/OU=Apple Configuration Profiles',
      ],
      { stdio: 'pipe' }
    );
    fs.chmodSync(SIGNER_KEY_PATH, 0o600);

    fs.writeFileSync(
      SIGNER_EXT_PATH,
      [
        'basicConstraints=CA:FALSE',
        'keyUsage=critical,digitalSignature',
        'extendedKeyUsage=codeSigning,emailProtection',
      ].join('\n'),
      'utf8'
    );

    execFileSync(
      'openssl',
      [
        'x509',
        '-req',
        '-in',
        csrPath,
        '-CA',
        CA_CERT_PATH,
        '-CAkey',
        CA_KEY_PATH,
        '-CAcreateserial',
        '-out',
        SIGNER_CERT_PATH,
        '-days',
        '1825',
        '-extfile',
        SIGNER_EXT_PATH,
      ],
      { stdio: 'pipe' }
    );

    if (fs.existsSync(csrPath)) {
      fs.unlinkSync(csrPath);
    }
    return true;
  } catch (err) {
    console.warn('[iOS Signer] Could not generate local signing certificates:', err);
    return false;
  }
}

export function getIosSigningStatus(): IosSigningStatus {
  const custom = hasCustomCertPair();
  if (!custom) {
    ensureLocalSigningCertificates();
  }
  const activeCertPath = custom ? CUSTOM_CERT_PATH : SIGNER_CERT_PATH;

  if (!fs.existsSync(activeCertPath)) {
    return {
      opensslAvailable: false,
      ready: false,
      mode: custom ? 'custom_ca' : 'ra_local_ca',
      subject: '',
      issuer: '',
      validTo: '',
      fingerprintSha256: '',
      hasCustomChain: false,
    };
  }

  try {
    const out = execFileSync(
      'openssl',
      ['x509', '-in', activeCertPath, '-noout', '-subject', '-issuer', '-enddate', '-fingerprint', '-sha256'],
      { encoding: 'utf8', stdio: 'pipe' }
    );
    const getField = (prefix: string) =>
      out
        .split('\n')
        .find(l => l.startsWith(prefix))
        ?.slice(prefix.length)
        .trim() || '';

    return {
      opensslAvailable: true,
      ready: true,
      mode: custom ? 'custom_ca' : 'ra_local_ca',
      subject: getField('subject='),
      issuer: getField('issuer='),
      validTo: getField('notAfter='),
      fingerprintSha256: getField('sha256 Fingerprint=') || getField('SHA256 Fingerprint='),
      hasCustomChain: custom && fs.existsSync(CUSTOM_CHAIN_PATH),
    };
  } catch {
    return {
      opensslAvailable: false,
      ready: false,
      mode: custom ? 'custom_ca' : 'ra_local_ca',
      subject: '',
      issuer: '',
      validTo: '',
      fingerprintSha256: '',
      hasCustomChain: false,
    };
  }
}

export function saveCustomSigningCertificate(params: {
  certPem: string;
  keyPem: string;
  chainPem?: string;
}): IosSigningStatus {
  ensureCertsDir();
  const cleanCert = params.certPem.trim();
  const cleanKey = params.keyPem.trim();
  const cleanChain = (params.chainPem || '').trim();

  if (!cleanCert.includes('BEGIN CERTIFICATE') || !cleanKey.includes('PRIVATE KEY')) {
    throw new Error('Provide a valid PEM Certificate (-----BEGIN CERTIFICATE-----) and Private Key (-----BEGIN ... PRIVATE KEY-----).');
  }

  const tmpCert = path.join(os.tmpdir(), `ra-validate-cert-${Date.now()}.pem`);
  const tmpKey = path.join(os.tmpdir(), `ra-validate-key-${Date.now()}.pem`);
  try {
    fs.writeFileSync(tmpCert, cleanCert + '\n', { mode: 0o600 });
    fs.writeFileSync(tmpKey, cleanKey + '\n', { mode: 0o600 });

    const certPub = execFileSync('openssl', ['x509', '-in', tmpCert, '-pubkey', '-noout'], {
      encoding: 'utf8',
      stdio: 'pipe',
    }).trim();
    const keyPub = execFileSync('openssl', ['pkey', '-in', tmpKey, '-pubout'], {
      encoding: 'utf8',
      stdio: 'pipe',
    }).trim();

    if (!certPub || certPub !== keyPub) {
      throw new Error('The uploaded certificate and private key do not match.');
    }

    fs.writeFileSync(CUSTOM_CERT_PATH, cleanCert + '\n', { mode: 0o644 });
    fs.writeFileSync(CUSTOM_KEY_PATH, cleanKey + '\n', { mode: 0o600 });
    if (cleanChain && cleanChain.includes('BEGIN CERTIFICATE')) {
      fs.writeFileSync(CUSTOM_CHAIN_PATH, cleanChain + '\n', { mode: 0o644 });
    } else if (fs.existsSync(CUSTOM_CHAIN_PATH)) {
      fs.unlinkSync(CUSTOM_CHAIN_PATH);
    }
    return getIosSigningStatus();
  } finally {
    if (fs.existsSync(tmpCert)) fs.unlinkSync(tmpCert);
    if (fs.existsSync(tmpKey)) fs.unlinkSync(tmpKey);
  }
}

export function clearCustomSigningCertificate(): IosSigningStatus {
  if (fs.existsSync(CUSTOM_CERT_PATH)) fs.unlinkSync(CUSTOM_CERT_PATH);
  if (fs.existsSync(CUSTOM_KEY_PATH)) fs.unlinkSync(CUSTOM_KEY_PATH);
  if (fs.existsSync(CUSTOM_CHAIN_PATH)) fs.unlinkSync(CUSTOM_CHAIN_PATH);
  return getIosSigningStatus();
}

export function getRootCaDerBuffer(): Buffer {
  ensureLocalSigningCertificates();
  if (!fs.existsSync(CA_CERT_PATH)) {
    throw new Error('Ra Root CA certificate is not available.');
  }
  return execFileSync('openssl', ['x509', '-in', CA_CERT_PATH, '-outform', 'DER'], {
    stdio: 'pipe',
  });
}

export function signMobileConfigXml(profileXml: string): {
  buffer: Buffer;
  signed: boolean;
  mode: 'custom_ca' | 'ra_local_ca' | 'unsigned';
} {
  const useCustom = hasCustomCertPair();
  if (!useCustom && !ensureLocalSigningCertificates()) {
    return { buffer: Buffer.from(profileXml, 'utf8'), signed: false, mode: 'unsigned' };
  }

  const signerCert = useCustom ? CUSTOM_CERT_PATH : SIGNER_CERT_PATH;
  const signerKey = useCustom ? CUSTOM_KEY_PATH : SIGNER_KEY_PATH;
  const certChain = useCustom
    ? fs.existsSync(CUSTOM_CHAIN_PATH)
      ? CUSTOM_CHAIN_PATH
      : null
    : CA_CERT_PATH;

  const suffix = `${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
  const tmpIn = path.join(os.tmpdir(), `ra-mc-in-${suffix}.mobileconfig`);
  const tmpOut = path.join(os.tmpdir(), `ra-mc-out-${suffix}.mobileconfig`);

  try {
    fs.writeFileSync(tmpIn, profileXml, 'utf8');
    const args = [
      'smime',
      '-sign',
      '-signer',
      signerCert,
      '-inkey',
      signerKey,
      ...(certChain ? ['-certfile', certChain] : []),
      '-in',
      tmpIn,
      '-out',
      tmpOut,
      '-outform',
      'der',
      '-nodetach',
    ];
    execFileSync('openssl', args, { stdio: 'pipe' });
    const signedBuf = fs.readFileSync(tmpOut);
    return {
      buffer: signedBuf,
      signed: true,
      mode: useCustom ? 'custom_ca' : 'ra_local_ca',
    };
  } catch (err) {
    console.warn('[iOS Signer] CMS profile signing failed, serving unsigned XML fallback:', err);
    return { buffer: Buffer.from(profileXml, 'utf8'), signed: false, mode: 'unsigned' };
  } finally {
    if (fs.existsSync(tmpIn)) fs.unlinkSync(tmpIn);
    if (fs.existsSync(tmpOut)) fs.unlinkSync(tmpOut);
  }
}
