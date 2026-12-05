import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type express from 'express';
import QRCode from 'qrcode';
import { db } from './db.ts';
import type {
  PrivacyGuardianReport,
  PrivacyThreatEvent,
  SecurityLeakFinding,
  WireGuardGeneratedConfig,
} from './types.ts';

const PROJECT_ROOT = path.resolve(process.cwd());
const SCAN_DIRS = ['src', 'server', 'public', 'data/workspace', 'data/projects'] as const;
const SCAN_ROOT_FILES = ['server.ts', 'index.html', 'package.json'] as const;
const SCANNABLE_EXTS = new Set(['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs', '.html', '.json', '.css']);
const MAX_SCAN_FILE_BYTES = 350_000;

interface RateBucket {
  count: number;
  resetAt: number;
}

const SUSPICIOUS_PROBE_PATTERNS: Array<{ label: string; regex: RegExp }> = [
  { label: 'Environment file probe', regex: /(?:^|\/)\.env(?:\.|$)/i },
  { label: 'Git repository probe', regex: /(?:^|\/)\.git(?:\/|$)/i },
  { label: 'Credential/SSH/AWS probe', regex: /(?:^|\/)\.(?:aws|ssh|htpasswd|npmrc|docker)(?:\/|$)/i },
  { label: 'CMS/Admin scanner probe', regex: /\/(?:wp-admin|wp-login\.php|xmlrpc\.php|phpmyadmin|adminer)/i },
  { label: 'Path traversal sequence', regex: /\.\.(?:\/|\\|%2f|%5c)/i },
  { label: 'Null-byte injection probe', regex: /\0|%00/i },
  { label: 'Script injection probe in query', regex: /(?:<script|%3cscript|javascript:)/i },
  { label: 'SQL union injection probe', regex: /\bunion(?:\s|%20|\+)+all(?:\s|%20|\+)+select\b/i },
];

const HARDENED_HEADERS = [
  'X-Content-Type-Options: nosniff',
  'Referrer-Policy: no-referrer',
  'Permissions-Policy: interest-cohort=(), browsing-topics=(), camera=(self), microphone=(self)',
  'X-DNS-Prefetch-Control: off',
  'Cache-Control: no-store (sensitive routes)',
];

function anonymizeIp(rawIp: string | undefined): string {
  const ip = String(rawIp || 'unknown').trim();
  return crypto.createHash('sha256').update(`zaric-shield:${ip}`).digest('hex').slice(0, 10);
}

function redactSecretSnippet(lineText: string): string {
  return lineText
    .trim()
    .slice(0, 140)
    .replace(/(AIza[0-9A-Za-z_-]{4})[0-9A-Za-z_-]{20,}/g, '$1********[REDACTED]')
    .replace(/(sk-(?:live|proj|test|ant)-[0-9A-Za-z_-]{4})[0-9A-Za-z_-]{10,}/g, '$1********[REDACTED]')
    .replace(/(-----BEGIN [A-Z ]*PRIVATE KEY-----)/g, '$1 [KEY MATERIAL REDACTED]');
}

export function redactSensitiveText(input: string): string {
  return String(input || '')
    .replace(/AIza[0-9A-Za-z_-]{30,}/g, 'AIza[REDACTED]')
    .replace(/sk-(?:live|proj|test|ant)-[0-9A-Za-z_-]{16,}/g, 'sk-[REDACTED]')
    .replace(/-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g, '[PRIVATE KEY REDACTED]');
}

function sanitizeConfigToken(raw: string, maxLen: number = 128): string {
  return String(raw || '')
    .replace(/[\r\n\0]/g, '')
    .trim()
    .slice(0, maxLen);
}

export class PrivacyGuardianService {
  private readonly startedAt = new Date().toISOString();
  private blockedProbesCount = 0;
  private rateLimitedCount = 0;
  private recentThreats: PrivacyThreatEvent[] = [];
  private lastScanAt: string | null = null;
  private scannedFilesCount = 0;
  private latestFindings: SecurityLeakFinding[] = [];
  private rateBuckets = new Map<string, RateBucket>();

  private recordThreat(event: Omit<PrivacyThreatEvent, 'id' | 'timestamp'>): void {
    const full: PrivacyThreatEvent = {
      id: `thr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: new Date().toISOString(),
      ...event,
    };
    this.recentThreats.unshift(full);
    this.recentThreats = this.recentThreats.slice(0, 50);
    db.logAudit('system', `SHIELD_${event.kind.toUpperCase()}`, `${event.detail} (${event.path})`, false, 'system');
  }

  private checkRateLimit(key: string, maxRequests: number, windowMs: number): boolean {
    const now = Date.now();
    // Prune stale buckets periodically
    if (this.rateBuckets.size > 2000) {
      for (const [k, b] of this.rateBuckets.entries()) {
        if (b.resetAt <= now) this.rateBuckets.delete(k);
      }
    }
    const existing = this.rateBuckets.get(key);
    if (!existing || existing.resetAt <= now) {
      this.rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
      return true;
    }
    existing.count += 1;
    return existing.count <= maxRequests;
  }

  public middleware(): express.RequestHandler {
    return (req, res, next) => {
      // 1. Apply privacy & anti-sniffing headers without breaking AI Studio iFrame preview
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Referrer-Policy', 'no-referrer');
      res.setHeader('X-DNS-Prefetch-Control', 'off');
      res.setHeader(
        'Permissions-Policy',
        'interest-cohort=(), browsing-topics=(), camera=(self), microphone=(self)'
      );
      if (
        req.path.startsWith('/api/privacy/') ||
        req.path.startsWith('/api/security/') ||
        req.path.startsWith('/api/auth/')
      ) {
        res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
        res.setHeader('Pragma', 'no-cache');
      }

      // 2. Inspect path & query for exploit scanners / path traversal / probe attempts
      const rawUrl = String(req.originalUrl || req.url || req.path || '');
      const isLegitFileRead =
        req.path === '/api/architect/file' ||
        req.path === '/api/workspace/file' ||
        req.path === '/api/cloud-pc/files';
      if (!isLegitFileRead) {
        for (const rule of SUSPICIOUS_PROBE_PATTERNS) {
          if (rule.regex.test(rawUrl)) {
            this.blockedProbesCount += 1;
            const clientHash = anonymizeIp(req.ip || (req.headers['x-forwarded-for'] as string));
            this.recordThreat({
              kind: 'probe_blocked',
              path: req.path.slice(0, 120),
              detail: `Blocked ${rule.label}`,
              clientHash,
            });
            return res.status(403).json({
              error: 'Request blocked by Zaric Privacy Shield.',
            });
          }
        }
      }

      // 3. Sliding-window rate limiting on auth & API routes
      if (
        req.path.startsWith('/api/') &&
        req.path !== '/api/health' &&
        !req.path.endsWith('/stream')
      ) {
        const ipRaw = String(req.headers['x-forwarded-for'] || req.ip || 'local').split(',')[0].trim();
        const isStrictAuth =
          req.path === '/api/auth/login' ||
          req.path === '/api/auth/bootstrap' ||
          req.path === '/api/auth/firebase-login' ||
          req.path === '/api/security/sovereign-lock';

        const bucketKey = `${isStrictAuth ? 'auth' : 'api'}:${ipRaw}`;
        const limit = isStrictAuth ? 30 : 420;
        if (!this.checkRateLimit(bucketKey, limit, 60_000)) {
          this.rateLimitedCount += 1;
          const clientHash = anonymizeIp(ipRaw);
          this.recordThreat({
            kind: 'rate_limited',
            path: req.path.slice(0, 120),
            detail: `Rate limit exceeded on ${isStrictAuth ? 'authentication' : 'API'} route`,
            clientHash,
          });
          return res.status(429).json({
            error: 'Too many requests. Privacy Shield temporarily throttled this client.',
          });
        }
      }

      next();
    };
  }

  private collectScannableFiles(): string[] {
    const out: string[] = [];
    const walk = (absDir: string) => {
      if (!fs.existsSync(absDir)) return;
      const entries = fs.readdirSync(absDir, { withFileTypes: true });
      for (const entry of entries) {
        if (
          entry.name === 'node_modules' ||
          entry.name === 'dist' ||
          entry.name === '.git' ||
          entry.name === 'self_backups' ||
          entry.name.startsWith('.')
        ) {
          continue;
        }
        const full = path.resolve(absDir, entry.name);
        if (!full.startsWith(PROJECT_ROOT + path.sep)) continue;
        if (entry.isDirectory()) {
          walk(full);
        } else if (entry.isFile()) {
          const ext = path.extname(entry.name).toLowerCase();
          if (SCANNABLE_EXTS.has(ext)) {
            const rel = path.relative(PROJECT_ROOT, full).replace(/\\/g, '/');
            if (rel !== 'server/privacy_guardian.ts') {
              out.push(rel);
            }
          }
        }
      }
    };

    for (const f of SCAN_ROOT_FILES) {
      const abs = path.resolve(PROJECT_ROOT, f);
      if (fs.existsSync(abs) && fs.statSync(abs).isFile()) {
        out.push(f);
      }
    }
    for (const d of SCAN_DIRS) {
      walk(path.resolve(PROJECT_ROOT, d));
    }

    return Array.from(new Set(out));
  }

  public scanWorkspaceForLeaksAndRisks(): PrivacyGuardianReport {
    const files = this.collectScannableFiles();
    const findings: SecurityLeakFinding[] = [];
    let scannedCount = 0;

    for (const rel of files) {
      const abs = path.resolve(PROJECT_ROOT, rel);
      try {
        const stat = fs.statSync(abs);
        if (stat.size > MAX_SCAN_FILE_BYTES) continue;
        const content = fs.readFileSync(abs, 'utf8');
        scannedCount += 1;
        const lines = content.split('\n');

        for (let idx = 0; idx < lines.length; idx++) {
          const line = lines[idx];
          const lineNo = idx + 1;

          // 1. Hardcoded Google API Key check (exclude Firebase browser public config inside firebase-applet-config.json)
          if (
            rel !== 'firebase-applet-config.json' &&
            /['"`]AIza[0-9A-Za-z_-]{30,}['"`]/.test(line)
          ) {
            findings.push({
              id: `leak-${rel}-${lineNo}-google`,
              filePath: rel,
              line: lineNo,
              severity: 'high',
              category: 'exposed_secret',
              summary: 'Potential hardcoded Google API key found outside environment config.',
              snippetRedacted: redactSecretSnippet(line),
            });
          }

          // 2. Hardcoded OpenAI / Stripe / Anthropic style secret key
          if (/['"`]sk-(?:live|proj|test|ant)-[0-9A-Za-z_-]{18,}['"`]/.test(line)) {
            findings.push({
              id: `leak-${rel}-${lineNo}-sk`,
              filePath: rel,
              line: lineNo,
              severity: 'high',
              category: 'exposed_secret',
              summary: 'Potential hardcoded secret API key detected in source.',
              snippetRedacted: redactSecretSnippet(line),
            });
          }

          // 3. Embedded PEM private key blocks (skip test fixtures or template placeholders)
          if (
            /-----BEGIN (?:RSA |EC |OPENSSH |PRIVATE )?PRIVATE KEY-----/.test(line) &&
            !rel.startsWith('tests/') &&
            !line.includes('REDACTED')
          ) {
            findings.push({
              id: `leak-${rel}-${lineNo}-pem`,
              filePath: rel,
              line: lineNo,
              severity: 'high',
              category: 'private_key',
              summary: 'Embedded PEM private key marker found inside source.',
              snippetRedacted: redactSecretSnippet(line),
            });
          }

          // 4. DOM XSS sink check in client UI
          if (rel.startsWith('src/') && /dangerouslySetInnerHTML|\.innerHTML\s*=/.test(line)) {
            findings.push({
              id: `risk-${rel}-${lineNo}-xss`,
              filePath: rel,
              line: lineNo,
              severity: 'medium',
              category: 'xss_sink',
              summary: 'Direct HTML injection sink detected; prefer safe JSX binding.',
              snippetRedacted: redactSecretSnippet(line),
            });
          }

          // 5. Dynamic eval / shell:true outside isolated VM runners
          if (
            rel !== 'server/tools.ts' &&
            rel !== 'server/self_architect.ts' &&
            rel !== 'server/test_runner.ts' &&
            /\beval\s*\(/.test(line)
          ) {
            findings.push({
              id: `risk-${rel}-${lineNo}-eval`,
              filePath: rel,
              line: lineNo,
              severity: 'medium',
              category: 'unsafe_eval',
              summary: 'Unconfined eval() call detected outside V8 sandbox module.',
              snippetRedacted: redactSecretSnippet(line),
            });
          }

          if (findings.length >= 60) break;
        }
      } catch {
        // skip unreadable transient file
      }
      if (findings.length >= 60) break;
    }

    this.lastScanAt = new Date().toISOString();
    this.scannedFilesCount = scannedCount;
    this.latestFindings = findings;

    if (findings.some(f => f.severity === 'high')) {
      this.recordThreat({
        kind: 'leak_flagged',
        path: findings[0].filePath,
        detail: `Leak scanner flagged ${findings.length} security/secret item(s)`,
        clientHash: 'self-scan',
      });
    }

    return this.getReport();
  }

  public getReport(): PrivacyGuardianReport {
    const highCount = this.latestFindings.filter(f => f.severity === 'high').length;
    const medCount = this.latestFindings.filter(f => f.severity === 'medium').length;
    const overallGrade: PrivacyGuardianReport['overallGrade'] =
      highCount > 0 ? 'C' : medCount > 0 ? 'B' : this.lastScanAt ? 'A+' : 'A';

    return {
      shieldActive: true,
      startedAt: this.startedAt,
      blockedProbesCount: this.blockedProbesCount,
      rateLimitedCount: this.rateLimitedCount,
      lastScanAt: this.lastScanAt,
      scannedFilesCount: this.scannedFilesCount,
      findingsCount: this.latestFindings.length,
      overallGrade,
      headersHardened: HARDENED_HEADERS,
      recentThreats: [...this.recentThreats],
      findings: [...this.latestFindings],
    };
  }

  public async generateWireGuardProfile(params?: {
    dnsProvider?: 'cloudflare' | 'quad9' | 'mullvad';
    fullTunnelKillSwitch?: boolean;
    endpointHost?: string;
    serverPublicKey?: string;
    clientAddressSuffix?: number;
  }): Promise<WireGuardGeneratedConfig> {
    const dnsProvider: WireGuardGeneratedConfig['dnsProvider'] =
      params?.dnsProvider === 'quad9' || params?.dnsProvider === 'mullvad'
        ? params.dnsProvider
        : 'cloudflare';

    const dnsServers =
      dnsProvider === 'quad9'
        ? '9.9.9.9, 149.112.112.112'
        : dnsProvider === 'mullvad'
        ? '194.242.2.4'
        : '1.1.1.1, 1.0.0.1';

    const fullTunnelKillSwitch = params?.fullTunnelKillSwitch !== false;
    const persistentKeepalive = 25;

    // Generate authentic Curve25519 (X25519) WireGuard keypair in memory ONLY (never saved to disk)
    const { publicKey, privateKey } = crypto.generateKeyPairSync('x25519');
    const privDer = privateKey.export({ format: 'der', type: 'pkcs8' }) as Buffer;
    const pubDer = publicKey.export({ format: 'der', type: 'spki' }) as Buffer;
    const clientPrivateKey = privDer.subarray(-32).toString('base64');
    const clientPublicKey = pubDer.subarray(-32).toString('base64');

    const rawHost = sanitizeConfigToken(params?.endpointHost || '', 120);
    const endpointHost =
      rawHost && /^[a-zA-Z0-9._-]+(?::\d{1,5})?$/.test(rawHost)
        ? rawHost.includes(':')
          ? rawHost
          : `${rawHost}:51820`
        : '<YOUR_VPN_HOST_OR_IP>:51820';

    const rawServerKey = sanitizeConfigToken(params?.serverPublicKey || '', 64);
    const serverPublicKey =
      rawServerKey && /^[A-Za-z0-9+/]{42,43}=$/.test(rawServerKey)
        ? rawServerKey
        : '<YOUR_VPN_SERVER_PUBLIC_KEY>';

    const suffixNum = Math.min(254, Math.max(2, Number(params?.clientAddressSuffix) || 2));
    const clientAddressV4 = `10.66.66.${suffixNum}/32`;
    const clientAddressV6 = `fd42:42:42::${suffixNum}/128`;
    const allowedIps = fullTunnelKillSwitch ? '0.0.0.0/0, ::/0' : '10.66.66.0/24, fd42:42:42::/64';

    const configText = [
      '# Zaric Privacy Shield — Encrypted WireGuard Roaming Tunnel',
      `# Client Public Key: ${clientPublicKey}`,
      '# Keep PrivateKey secret. Generated ephemerally in RAM and never stored on the server.',
      '',
      '[Interface]',
      `PrivateKey = ${clientPrivateKey}`,
      `Address = ${clientAddressV4}, ${clientAddressV6}`,
      `DNS = ${dnsServers}`,
      'MTU = 1280',
      '',
      '[Peer]',
      `PublicKey = ${serverPublicKey}`,
      `Endpoint = ${endpointHost}`,
      `AllowedIPs = ${allowedIps}`,
      `PersistentKeepalive = ${persistentKeepalive}`,
      '',
    ].join('\n');

    const serverPeerCommand = `sudo wg set wg0 peer ${clientPublicKey} allowed-ips ${clientAddressV4},${clientAddressV6}`;

    let qrDataUrl: string | undefined;
    try {
      qrDataUrl = await QRCode.toDataURL(configText, {
        width: 260,
        margin: 2,
        color: { dark: '#09090e', light: '#ffffff' },
      });
    } catch {
      qrDataUrl = undefined;
    }

    return {
      clientPublicKey,
      clientAddressV4,
      clientAddressV6,
      dnsProvider,
      dnsServers,
      fullTunnelKillSwitch,
      persistentKeepalive,
      endpointHost,
      configText,
      serverPeerCommand,
      qrDataUrl,
      generatedAt: new Date().toISOString(),
    };
  }
}

export const privacyGuardian = new PrivacyGuardianService();
