// Generates iPhone Home Screen / Lock Screen Widget scripts, Siri AppIntent Swift kits,
// speech-clean responses for Apple Shortcuts, and pure-Node .zip archives.

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

export function buildZipBuffer(
  entries: Array<{ name: string; content: string | Buffer }>
): Buffer {
  const localChunks: Buffer[] = [];
  const centralChunks: Buffer[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBuf = Buffer.from(entry.name, 'utf8');
    const dataBuf = Buffer.isBuffer(entry.content)
      ? entry.content
      : Buffer.from(entry.content, 'utf8');
    const crc = crc32(dataBuf);

    // Local file header (30 bytes + filename)
    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0); // Local header signature
    localHeader.writeUInt16LE(20, 4); // Version needed
    localHeader.writeUInt16LE(0x0800, 6); // UTF-8 filename flag
    localHeader.writeUInt16LE(0, 8); // Compression: 0 (store)
    localHeader.writeUInt16LE(0, 10); // Mod time
    localHeader.writeUInt16LE(0x5421, 12); // Mod date
    localHeader.writeUInt32LE(crc, 14);
    localHeader.writeUInt32LE(dataBuf.length, 18);
    localHeader.writeUInt32LE(dataBuf.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28);

    const localRecord = Buffer.concat([localHeader, nameBuf, dataBuf]);
    localChunks.push(localRecord);

    // Central directory header (46 bytes + filename)
    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(20, 4);
    centralHeader.writeUInt16LE(20, 6);
    centralHeader.writeUInt16LE(0x0800, 8);
    centralHeader.writeUInt16LE(0, 10);
    centralHeader.writeUInt16LE(0, 12);
    centralHeader.writeUInt16LE(0x5421, 14);
    centralHeader.writeUInt32LE(crc, 16);
    centralHeader.writeUInt32LE(dataBuf.length, 20);
    centralHeader.writeUInt32LE(dataBuf.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30);
    centralHeader.writeUInt16LE(0, 32);
    centralHeader.writeUInt16LE(0, 34);
    centralHeader.writeUInt16LE(0, 36);
    centralHeader.writeUInt32LE(0, 38);
    centralHeader.writeUInt32LE(offset, 42);

    centralChunks.push(Buffer.concat([centralHeader, nameBuf]));
    offset += localRecord.length;
  }

  const centralDir = Buffer.concat(centralChunks);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralDir.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localChunks, centralDir, eocd]);
}

export function stripMarkdownForSpeech(text: string): string {
  return text
    .replace(/```[\s\S]*?```/g, ' code snippet omitted. ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/!\[([^\]]*)\]\([^)]+\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/https?:\/\/[^\s)]+/g, '')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/[*_~>-]{1,3}/g, '')
    .replace(/\[\d+\]/g, '')
    .replace(/\n{2,}/g, '. ')
    .replace(/\n+/g, ', ')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function buildAppleMobileConfigProfile(
  serverUrl: string,
  iconBase64?: string,
  opts?: {
    launchPath?: string;
    displayName?: string;
    label?: string;
    organization?: string;
    profileDescription?: string;
    identifierSuffix?: string;
    uuidSeed?: string;
  }
): string {
  const cleanUrl = serverUrl.replace(/\/+$/, '');
  const pathPart = opts?.launchPath
    ? opts.launchPath.startsWith('/')
      ? opts.launchPath
      : `/${opts.launchPath}`
    : '/';
  const launchUrl = escapeXml(`${cleanUrl}${pathPart}`);
  const label = escapeXml(opts?.label || 'Zaric');
  const displayName = escapeXml(opts?.displayName || 'Zaric AI iPhone Companion');
  const org = escapeXml(opts?.organization || 'Zaric AI');
  const desc = escapeXml(
    opts?.profileDescription ||
      `Installs Zaric separately alongside Ra (${cleanUrl}) with low-power network continuity, standalone server URL support, and direct Siri/Voice access.`
  );
  const suffix = (opts?.identifierSuffix || 'companion').replace(/[^a-zA-Z0-9.-]/g, '');
  const seed = (opts?.uuidSeed || '5A71C001').replace(/[^A-F0-9]/gi, '').slice(0, 8).padEnd(8, '0').toUpperCase();
  const iconXml = iconBase64
    ? `\n\t\t\t<key>Icon</key>\n\t\t\t<data>\n\t\t\t${iconBase64}\n\t\t\t</data>`
    : '';

  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
\t<key>PayloadContent</key>
\t<array>
\t\t<dict>
\t\t\t<key>FullScreen</key>
\t\t\t<true/>${iconXml}
\t\t\t<key>IgnoreManifestScope</key>
\t\t\t<false/>
\t\t\t<key>IsRemovable</key>
\t\t\t<true/>
\t\t\t<key>Label</key>
\t\t\t<string>${label}</string>
\t\t\t<key>PayloadDescription</key>
\t\t\t<string>${desc}</string>
\t\t\t<key>PayloadDisplayName</key>
\t\t\t<string>${label}</string>
\t\t\t<key>PayloadIdentifier</key>
\t\t\t<string>com.zaric.${suffix}.webclip</string>
\t\t\t<key>PayloadType</key>
\t\t\t<string>com.apple.webClip.managed</string>
\t\t\t<key>PayloadUUID</key>
\t\t\t<string>${seed}-9B4C-4F12-A833-1C9E64F20001</string>
\t\t\t<key>PayloadVersion</key>
\t\t\t<integer>1</integer>
\t\t\t<key>Precomposed</key>
\t\t\t<true/>
\t\t\t<key>URL</key>
\t\t\t<string>${launchUrl}</string>
\t\t</dict>
\t</array>
\t<key>PayloadDescription</key>
\t<string>${desc}</string>
\t<key>PayloadDisplayName</key>
\t<string>${displayName}</string>
\t<key>PayloadIdentifier</key>
\t<string>com.zaric.${suffix}.profile</string>
\t<key>PayloadOrganization</key>
\t<string>${org}</string>
\t<key>PayloadRemovalDisallowed</key>
\t<false/>
\t<key>PayloadType</key>
\t<string>Configuration</string>
\t<key>PayloadUUID</key>
\t<string>${seed}-9B4C-4F12-A833-1C9E64F20002</string>
\t<key>PayloadVersion</key>
\t<integer>1</integer>
</dict>
</plist>
`;
}

export function buildEncryptedDnsMobileConfig(
  provider: 'cloudflare' | 'quad9' | 'mullvad' = 'cloudflare'
): string {
  const isQuad9 = provider === 'quad9';
  const isMullvad = provider === 'mullvad';
  const serverUrl = isQuad9
    ? 'https://dns.quad9.net/dns-query'
    : isMullvad
    ? 'https://adblock.dns.mullvad.net/dns-query'
    : 'https://cloudflare-dns.com/dns-query';
  const serverAddresses = isQuad9
    ? ['9.9.9.9', '149.112.112.112', '2620:fe::fe', '2620:fe::9']
    : isMullvad
    ? ['194.242.2.4', '2a07:e340::4']
    : ['1.1.1.1', '1.0.0.1', '2606:4700:4700::1111', '2606:4700:4700::1001'];
  const providerLabel = isQuad9
    ? 'Quad9 (9.9.9.9)'
    : isMullvad
    ? 'Mullvad Ad-Block (194.242.2.4)'
    : 'Cloudflare (1.1.1.1)';
  const payloadId = isQuad9
    ? 'com.ra.privacy.dns.quad9'
    : isMullvad
    ? 'com.ra.privacy.dns.mullvad'
    : 'com.ra.privacy.dns.cloudflare';
  const innerUuid = isQuad9
    ? 'C9D1A108-7E3A-4C91-9A22-0B8F52E20001'
    : isMullvad
    ? 'C9D1A108-7E3A-4C91-9A22-0B8F52E30001'
    : 'C9D1A108-7E3A-4C91-9A22-0B8F52E10001';
  const outerUuid = isQuad9
    ? 'C9D1A108-7E3A-4C91-9A22-0B8F52E20002'
    : isMullvad
    ? 'C9D1A108-7E3A-4C91-9A22-0B8F52E30002'
    : 'C9D1A108-7E3A-4C91-9A22-0B8F52E10002';

  const addrXml = serverAddresses.map(ip => `\t\t\t\t\t<string>${ip}</string>`).join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
\t<key>PayloadContent</key>
\t<array>
\t\t<dict>
\t\t\t<key>DNSSettings</key>
\t\t\t<dict>
\t\t\t\t<key>DNSProtocol</key>
\t\t\t\t<string>HTTPS</string>
\t\t\t\t<key>ServerAddresses</key>
\t\t\t\t<array>
${addrXml}
\t\t\t\t</array>
\t\t\t\t<key>ServerURL</key>
\t\t\t\t<string>${serverUrl}</string>
\t\t\t</dict>
\t\t\t<key>PayloadDescription</key>
\t\t\t<string>Encrypts DNS queries across both Wi-Fi and Cellular connections using ${providerLabel} DNS-over-HTTPS.</string>
\t\t\t<key>PayloadDisplayName</key>
\t\t\t<string>Ra Privacy · ${providerLabel} Encrypted DNS</string>
\t\t\t<key>PayloadIdentifier</key>
\t\t\t<string>${payloadId}.settings</string>
\t\t\t<key>PayloadType</key>
\t\t\t<string>com.apple.dnsSettings.managed</string>
\t\t\t<key>PayloadUUID</key>
\t\t\t<string>${innerUuid}</string>
\t\t\t<key>PayloadVersion</key>
\t\t\t<integer>1</integer>
\t\t</dict>
\t</array>
\t<key>PayloadDescription</key>
\t<string>Protects device DNS privacy across Wi-Fi and cellular networks using ${providerLabel} DNS-over-HTTPS.</string>
\t<key>PayloadDisplayName</key>
\t<string>Ra Device Privacy DNS (${providerLabel})</string>
\t<key>PayloadIdentifier</key>
\t<string>${payloadId}</string>
\t<key>PayloadOrganization</key>
\t<string>Ra Persistent AI</string>
\t<key>PayloadRemovalDisallowed</key>
\t<false/>
\t<key>PayloadType</key>
\t<string>Configuration</string>
\t<key>PayloadUUID</key>
\t<string>${outerUuid}</string>
\t<key>PayloadVersion</key>
\t<integer>1</integer>
</dict>
</plist>
`;
}

export function buildWireGuardRoamingTemplate(dnsServer: string = '1.1.1.1'): string {
  const cleanDns =
    dnsServer === '9.9.9.9'
      ? '9.9.9.9, 149.112.112.112'
      : dnsServer === '194.242.2.4'
      ? '194.242.2.4'
      : '1.1.1.1, 1.0.0.1';
  return `# Ra Roaming WireGuard Configuration Template
# Designed for continuous IP roaming between Wi-Fi and 4G/5G Cellular without dropping the tunnel.
# Import into the official WireGuard app (iOS, Android, macOS, Windows, Linux) and fill in your VPN endpoint & keys.

[Interface]
PrivateKey = <YOUR_CLIENT_PRIVATE_KEY>
Address = 10.66.66.2/32
DNS = ${cleanDns}
MTU = 1280

[Peer]
PublicKey = <YOUR_VPN_SERVER_PUBLIC_KEY>
Endpoint = <YOUR_VPN_HOST_OR_IP>:51820
AllowedIPs = 0.0.0.0/0, ::/0
# PersistentKeepalive keeps NAT mappings alive across Wi-Fi <-> Cellular handoffs
PersistentKeepalive = 25
`;
}

export function buildScriptableWidgetScript(serverUrl: string): string {
  const cleanUrl = serverUrl.replace(/\/+$/, '');
  return `// Variables used by Scriptable.
// These must be at the very top of the file. Do not edit.
// icon-color: deep-amber; icon-glyph: sun;
//
// Ra AI Companion — iPhone Home Screen & Lock Screen Widget
// Install the free "Scriptable" app from the iOS App Store, import this script,
// then add a Scriptable Small, Medium, or Lock Screen Widget pointing to "RaSolarWidget".

const RA_SERVER_URL = "${cleanUrl}";
const VOICE_DEEP_LINK = RA_SERVER_URL + "/?action=voice";
const STUDIO_DEEP_LINK = RA_SERVER_URL + "/?tab=creative";

async function fetchRaWidgetData() {
  const req = new Request(RA_SERVER_URL + "/api/ios/widget-data");
  req.timeoutInterval = 8;
  try {
    return await req.loadJSON();
  } catch (err) {
    return {
      appName: "Ra AI",
      status: "offline",
      latestMemory: "Tap to launch Ra Voice & reconnect.",
      latestDraft: null,
      memoryCount: 0,
      creativeDraftCount: 0,
      updatedAt: new Date().toISOString()
    };
  }
}

function buildWidget(data, family) {
  const widget = new ListWidget();
  widget.url = VOICE_DEEP_LINK;

  if (family === "accessoryRectangular") {
    const title = widget.addText("RA AI · VOICE READY");
    title.font = Font.boldSystemFont(11);
    const body = widget.addText(data.latestMemory || "Tap to speak with Ra");
    body.font = Font.systemFont(11);
    body.lineLimit = 2;
    return widget;
  }

  const grad = new LinearGradient();
  grad.colors = [new Color("#09090e"), new Color("#11111a")];
  grad.locations = [0, 1];
  widget.backgroundGradient = grad;
  widget.setPadding(14, 16, 14, 16);

  const header = widget.addStack();
  header.layoutHorizontally();
  header.centerAlignContent();

  const brand = header.addText("RA");
  brand.font = Font.boldSystemFont(14);
  brand.textColor = new Color("#f59e0b");

  header.addSpacer();

  const statusText = header.addText(data.status === "offline" ? "Cached" : "Ready");
  statusText.font = Font.mediumSystemFont(10);
  statusText.textColor = data.status === "offline" ? new Color("#a1a1aa") : new Color("#34d399");

  widget.addSpacer(8);

  const headline = widget.addText(
    family === "small"
      ? "Tap to Ask Ra"
      : (data.latestDraft && data.latestDraft.title ? "Draft: " + data.latestDraft.title : "Ra Assistant & Memory")
  );
  headline.font = Font.semiboldSystemFont(family === "small" ? 14 : 15);
  headline.textColor = Color.white();
  headline.lineLimit = 2;

  widget.addSpacer(4);

  const detail = widget.addText(
    data.latestMemory || "Connected for instant voice answers, live search, and creative writing."
  );
  detail.font = Font.regularSystemFont(11);
  detail.textColor = new Color("#a1a1aa");
  detail.lineLimit = family === "small" ? 3 : 2;

  widget.addSpacer();

  if (family !== "small") {
    const footer = widget.addStack();
    footer.layoutHorizontally();
    footer.centerAlignContent();

    const meta = footer.addText(
      (data.memoryCount || 0) + " memories · " + (data.creativeDraftCount || 0) + " drafts"
    );
    meta.font = Font.regularSystemFont(10);
    meta.textColor = new Color("#71717a");

    footer.addSpacer();

    const cta = footer.addText("Ask Ra →");
    cta.font = Font.semiboldSystemFont(11);
    cta.textColor = new Color("#fbbf24");
  }

  return widget;
}

const data = await fetchRaWidgetData();
const widget = buildWidget(data, config.widgetFamily || "medium");

if (config.runsInWidget) {
  Script.setWidget(widget);
} else {
  await widget.presentMedium();
}
Script.complete();
`;
}

export function buildXcodeIosKitFiles(serverUrl: string): Record<string, string> {
  const cleanUrl = serverUrl.replace(/\/+$/, '');

  return {
    'RaSiriClient.swift': `import Foundation

struct RaSiriAskRequest: Encodable {
    let query: String
    let voiceMode: Bool
    let saveToSession: Bool
}

struct RaSiriAskResponse: Decodable {
    let success: Bool
    let query: String
    let speechText: String
    let fullText: String
    let modelId: String?
    let latencyMs: Int?
}

struct RaWidgetSnapshot: Decodable {
    let appName: String
    let status: String
    let memoryCount: Int
    let creativeDraftCount: Int
    let latestMemory: String
    let latestDraftTitle: String?
    let updatedAt: String
}

final class RaSiriClient {
    static let shared = RaSiriClient()
    let baseURL = URL(string: "${cleanUrl}")!
    var accessToken: String = ""

    func askRa(query: String) async throws -> RaSiriAskResponse {
        var req = URLRequest(url: baseURL.appendingPathComponent("api/siri/ask"))
        req.httpMethod = "POST"
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        if !accessToken.isEmpty {
            req.setValue(accessToken, forHTTPHeaderField: "X-Ra-Token")
        }
        req.httpBody = try JSONEncoder().encode(
            RaSiriAskRequest(query: query, voiceMode: true, saveToSession: true)
        )
        let (data, _) = try await URLSession.shared.data(for: req)
        return try JSONDecoder().decode(RaSiriAskResponse.self, from: data)
    }

    func fetchWidgetSnapshot() async throws -> RaWidgetSnapshot {
        let url = baseURL.appendingPathComponent("api/ios/widget-data")
        let (data, _) = try await URLSession.shared.data(from: url)
        return try JSONDecoder().decode(RaWidgetSnapshot.self, from: data)
    }
}
`,

    'AskRaAppIntent.swift': `import AppIntents
import SwiftUI

/// Native Siri & Spotlight AppIntent (iOS 16+ / 17+ / 18+).
/// Say: "Hey Siri, Ask Ra" or assign this AppIntent to the iPhone Action Button.
@available(iOS 16.0, *)
struct AskRaIntent: AppIntent {
    static var title: LocalizedStringResource = "Ask Ra"
    static var description = IntentDescription("Speak directly to Ra AI with persistent memory, live search, and adaptive creative writing.")
    static var openAppWhenRun: Bool = false

    @Parameter(title: "Question or Request", requestValueDialog: "What would you like to ask Ra?")
    var query: String

    func perform() async throws -> some IntentResult & ProvidesDialog & ShowsSnippetView {
        let reply = try await RaSiriClient.shared.askRa(query: query)
        return .result(
            dialog: IntentDialog(stringLiteral: reply.speechText),
            view: RaSiriSnippetView(query: query, answer: reply.speechText)
        )
    }
}

@available(iOS 16.0, *)
struct RaSiriSnippetView: View {
    let query: String
    let answer: String

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack {
                Image(systemName: "sun.max.fill")
                    .foregroundStyle(.amber)
                Text("RA AI")
                    .font(.caption.bold())
                    .foregroundStyle(.secondary)
            }
            Text(query)
                .font(.caption)
                .foregroundStyle(.secondary)
            Text(answer)
                .font(.subheadline)
                .foregroundStyle(.primary)
        }
        .padding()
    }
}

@available(iOS 16.0, *)
struct RaAppShortcuts: AppShortcutsProvider {
    static var appShortcuts: [AppShortcut] {
        AppShortcut(
            intent: AskRaIntent(),
            phrases: [
                "Ask \\(.applicationName)",
                "Hey \\(.applicationName)",
                "Talk to \\(.applicationName)"
            ],
            shortTitle: "Ask Ra",
            systemImageName: "sun.max.fill"
        )
    }
}
`,

    'RaWidgetExtension.swift': `import WidgetKit
import SwiftUI

struct RaWidgetEntry: TimelineEntry {
    let date: Date
    let status: String
    let latestMemory: String
    let latestDraftTitle: String?
    let memoryCount: Int
    let creativeDraftCount: Int
}

struct RaTimelineProvider: TimelineProvider {
    func placeholder(in context: Context) -> RaWidgetEntry {
        RaWidgetEntry(
            date: Date(),
            status: "Ready",
            latestMemory: "Tap to ask Ra or launch live voice.",
            latestDraftTitle: nil,
            memoryCount: 0,
            creativeDraftCount: 0
        )
    }

    func getSnapshot(in context: Context, completion: @escaping (RaWidgetEntry) -> Void) {
        completion(placeholder(in: context))
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<RaWidgetEntry>) -> Void) {
        Task {
            let nextRefresh = Calendar.current.date(byAdding: .minute, value: 15, to: Date()) ?? Date()
            do {
                let snap = try await RaSiriClient.shared.fetchWidgetSnapshot()
                let entry = RaWidgetEntry(
                    date: Date(),
                    status: snap.status,
                    latestMemory: snap.latestMemory,
                    latestDraftTitle: snap.latestDraftTitle,
                    memoryCount: snap.memoryCount,
                    creativeDraftCount: snap.creativeDraftCount
                )
                completion(Timeline(entries: [entry], policy: .after(nextRefresh)))
            } catch {
                completion(Timeline(entries: [placeholder(in: context)], policy: .after(nextRefresh)))
            }
        }
    }
}

struct RaWidgetEntryView: View {
    @Environment(\\.widgetFamily) var family
    var entry: RaWidgetEntry

    var body: some View {
        Group {
            if family == .accessoryRectangular {
                VStack(alignment: .leading, spacing: 2) {
                    Text("RA AI · " + entry.status.uppercased())
                        .font(.caption2.bold())
                    Text(entry.latestMemory)
                        .font(.caption2)
                        .lineLimit(2)
                }
            } else {
                VStack(alignment: .leading, spacing: 6) {
                    HStack {
                        Image(systemName: "sun.max.fill")
                            .foregroundStyle(.orange)
                        Text("RA")
                            .font(.caption.bold())
                            .foregroundStyle(.orange)
                        Spacer()
                        Text(entry.status)
                            .font(.caption2)
                            .foregroundStyle(.green)
                    }

                    Text(entry.latestDraftTitle ?? "Tap to Speak with Ra")
                        .font(.headline)
                        .foregroundStyle(.white)
                        .lineLimit(2)

                    Text(entry.latestMemory)
                        .font(.caption)
                        .foregroundStyle(.gray)
                        .lineLimit(family == .systemSmall ? 2 : 3)

                    Spacer()

                    if family != .systemSmall {
                        HStack {
                            Text("\\(entry.memoryCount) memories · \\(entry.creativeDraftCount) drafts")
                                .font(.caption2)
                                .foregroundStyle(.gray)
                            Spacer()
                            Text("Voice →")
                                .font(.caption2.bold())
                                .foregroundStyle(.orange)
                        }
                    }
                }
                .padding()
                .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
                .background(Color(red: 0.04, green: 0.04, blue: 0.07))
            }
        }
        .widgetURL(URL(string: "${cleanUrl}/?action=voice"))
        .containerBackground(Color(red: 0.04, green: 0.04, blue: 0.07), for: .widget)
    }
}

@main
struct RaHomeWidget: Widget {
    let kind: String = "RaHomeWidget"

    var body: some WidgetConfiguration {
        StaticConfiguration(kind: kind, provider: RaTimelineProvider()) { entry in
            RaWidgetEntryView(entry: entry)
        }
        .configurationDisplayName("Ra AI Companion")
        .description("Live memory, adaptive drafts, and one-tap Siri/Voice launch.")
        .supportedFamilies([.systemSmall, .systemMedium, .systemLarge, .accessoryRectangular])
    }
}
`,

    'RaNetworkMonitor.swift': `import Foundation
import Network
import BackgroundTasks

/// Native iOS low-power background connection continuity monitor for Zaric (com.zaric.companion).
/// Uses Apple's Network.framework NWPathMonitor + URLSession handover settings + BGAppRefreshTask
/// so Zaric stays connected steadily across Wi-Fi <-> Cellular transitions without heavy battery drain.
@MainActor
final class RaNetworkMonitor: ObservableObject {
    static let shared = RaNetworkMonitor()
    static let keepaliveTaskId = "com.zaric.companion.keepalive"

    @Published private(set) var isConnected: Bool = true
    @Published private(set) var activeInterface: String = "Checking..."
    @Published private(set) var isExpensiveCellular: Bool = false

    private let monitor = NWPathMonitor()
    private let queue = DispatchQueue(label: "com.zaric.network.monitor", qos: .utility)

    /// Resilient low-power URLSession configured for Wi-Fi <-> Cellular handoffs
    lazy var resilientSession: URLSession = {
        let cfg = URLSessionConfiguration.default
        cfg.waitsForConnectivity = true
        cfg.allowsCellularAccess = true
        cfg.allowsConstrainedNetworkAccess = true
        cfg.allowsExpensiveNetworkAccess = true
        cfg.multipathServiceType = .handover
        cfg.timeoutIntervalForRequest = 12
        cfg.timeoutIntervalForResource = 30
        return URLSession(configuration: cfg)
    }()

    private init() {
        monitor.pathUpdateHandler = { [weak self] path in
            Task { @MainActor [weak self] in
                guard let self else { return }
                self.isConnected = (path.status == .satisfied)
                self.isExpensiveCellular = path.isExpensive
                if path.usesInterfaceType(.wifi) {
                    self.activeInterface = "Wi-Fi"
                } else if path.usesInterfaceType(.cellular) {
                    self.activeInterface = "Cellular (SIM)"
                } else if path.usesInterfaceType(.wiredEthernet) {
                    self.activeInterface = "Ethernet"
                } else {
                    self.activeInterface = path.status == .satisfied ? "Other" : "Offline"
                }
            }
        }
        monitor.start(queue: queue)
    }

    func registerLowPowerBackgroundKeepalive() {
        BGTaskScheduler.shared.register(forTaskWithIdentifier: Self.keepaliveTaskId, using: nil) { task in
            guard let refreshTask = task as? BGAppRefreshTask else {
                task.setTaskCompleted(success: false)
                return
            }
            self.scheduleNextLowPowerKeepalive()
            let opTask = Task {
                let ok = await self.verifyZaricReachability()
                refreshTask.setTaskCompleted(success: ok)
            }
            refreshTask.expirationHandler = {
                opTask.cancel()
            }
        }
        scheduleNextLowPowerKeepalive()
    }

    func scheduleNextLowPowerKeepalive() {
        let req = BGAppRefreshTaskRequest(identifier: Self.keepaliveTaskId)
        req.earliestBeginDate = Date(timeIntervalSinceNow: 15 * 60)
        try? BGTaskScheduler.shared.submit(req)
    }

    func verifyZaricReachability() async -> Bool {
        guard let url = URL(string: "${cleanUrl}/api/health") else { return false }
        var req = URLRequest(url: url)
        req.timeoutInterval = 5
        do {
            let (_, resp) = try await resilientSession.data(for: req)
            return (resp as? HTTPURLResponse)?.statusCode == 200
        } catch {
            return false
        }
    }
}
`,

    'Info-BackgroundModes.plist': `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
\t<key>CFBundleIdentifier</key>
\t<string>com.zaric.companion</string>
\t<key>UIBackgroundModes</key>
\t<array>
\t\t<string>fetch</string>
\t\t<string>processing</string>
\t\t<string>remote-notification</string>
\t</array>
\t<key>BGTaskSchedulerPermittedIdentifiers</key>
\t<array>
\t\t<string>com.zaric.companion.keepalive</string>
\t</array>
</dict>
</plist>
`,

    'README_XCODE_IOS.md': `# Zaric iOS Companion, Widget, Native Siri & Low-Power Background Continuity Kit

Server Endpoint: ${cleanUrl}
Bundle Identifier: com.zaric.companion (separate from Ra so both apps install side-by-side)

## Option 1 — Instant iPhone Setup (Zero Mac Needed)
1. **Home Screen App**: Open ${cleanUrl} in Safari on iPhone -> Share -> **Add to Home Screen** (or install \`Zaric-iPhone-App.mobileconfig\` with unique ID \`com.zaric.companion.profile\`, which sits side-by-side next to Ra without overriding Ra).
2. **Low-Power Connection Continuity**: Zaric pauses heavy polling when locked/backgrounded and uses instant \`visibilitychange\` / \`pageshow\` / \`online\` SSE resume + iOS \`apple-splash.jpg\` launch art to keep network handoffs fast without draining your battery.
3. **"Hey Siri, Ask Zaric"**: Create an Apple Shortcut named **Ask Zaric** -> Dictate Text -> POST \`${cleanUrl}/api/siri/ask\` -> Get \`speechText\` -> Speak Text.

## Option 2 — Native Xcode App + Background Continuity (iOS 16+)
1. Open Xcode -> **File > New > Project > iOS App** (SwiftUI), Bundle Identifier: \`com.zaric.companion\`.
2. Merge \`Info-BackgroundModes.plist\` keys (\`UIBackgroundModes: fetch, processing, remote-notification\` and \`BGTaskSchedulerPermittedIdentifiers: com.zaric.companion.keepalive\`).
3. Call \`RaNetworkMonitor.shared.registerLowPowerBackgroundKeepalive()\` at launch so iOS runs lightweight \`BGAppRefreshTask\` network keepalives cleanly without draining battery.
`,
  };
}
