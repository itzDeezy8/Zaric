import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { geminiQuotaGuard } from './gemini_quota.ts';
import type { GameEngineId, GeneratedGameScript } from './types.ts';

export function buildUnityScripts(baseUrl: string): Record<string, string> {
  const cleanBase = baseUrl.replace(/\/+$/, '');
  return {
    'RaAgent.cs': `using System;
using System.Collections;
using System.Text;
using UnityEngine;
using UnityEngine.Networking;

/// <summary>
/// Ra AI Companion Agent for Unity.
/// Connects any GameObject or NPC to Ra's intelligence and persistent memory.
/// </summary>
public class RaAgent : MonoBehaviour
{
    [Header("Server Configuration")]
    [Tooltip("Target URL of your Ra server")]
    public string raEndpoint = "${cleanBase}/api/chat";
    public string apiAccessToken = "YOUR_RA_ACCESS_TOKEN";

    [Header("Agent Identity")]
    public string characterName = "Ra Companion";
    [TextArea(3, 6)]
    public string roleInstructions = "You are Ra, a persistent companion in this 3D Unity game. Answer truthfully and guide the player.";

    [Serializable]
    public class RaChatPayload
    {
        public string message;
        public string taskMode = "general";
        public string modelId = "gemini-4-hydrogen";
    }

    [Serializable]
    public class RaChatResponse
    {
        public string response;
        public string modelId;
        public int latencyMs;
    }

    public delegate void OnRaResponseReceived(string responseText);
    public event OnRaResponseReceived OnResponse;

    public void SendMessageToRa(string playerInput)
    {
        StartCoroutine(PostMessageCoroutine(playerInput));
    }

    private IEnumerator PostMessageCoroutine(string userText)
    {
        var payload = new RaChatPayload { message = $"[{characterName}] {roleInstructions}\\nPlayer: {userText}" };
        string json = JsonUtility.ToJson(payload);

        using (UnityWebRequest req = new UnityWebRequest(raEndpoint, "POST"))
        {
            byte[] bodyRaw = Encoding.UTF8.GetBytes(json);
            req.uploadHandler = new UploadHandlerRaw(bodyRaw);
            req.downloadHandler = new DownloadHandlerBuffer();
            req.SetRequestHeader("Content-Type", "application/json");
            if (!string.IsNullOrEmpty(apiAccessToken) && apiAccessToken != "YOUR_RA_ACCESS_TOKEN")
            {
                req.SetRequestHeader("X-Ra-Token", apiAccessToken);
            }

            yield return req.SendWebRequest();

            if (req.result == UnityWebRequest.Result.Success)
            {
                RaChatResponse res = JsonUtility.FromJson<RaChatResponse>(req.downloadHandler.text);
                Debug.Log($"[RaAgent] Response ({res.latencyMs}ms): {res.response}");
                OnResponse?.Invoke(res.response);
            }
            else
            {
                Debug.LogError($"[RaAgent] Error connecting to Ra: {req.error}");
            }
        }
    }
}`,
    'RaWebGLBridge.cs': `using System.Runtime.InteropServices;
using UnityEngine;

/// <summary>
/// Bidirectional JavaScript <-> Unity WebGL Bridge.
/// </summary>
public class RaWebGLBridge : MonoBehaviour
{
    [DllImport("__Internal")]
    private static extern void SendToRaHost(string eventJson);

    public static RaWebGLBridge Instance { get; private set; }

    void Awake()
    {
        if (Instance == null) Instance = this;
        else Destroy(gameObject);
        DontDestroyOnLoad(gameObject);
    }

    public void OnRaEventFromBrowser(string eventDataJson)
    {
        Debug.Log($"[RaWebGLBridge] Received from browser: {eventDataJson}");
    }

    public void NotifyRaHost(string eventName, string data)
    {
        string payload = "{\\"event\\":\\"" + eventName + "\\",\\"data\\":\\"" + data + "\\"}";
#if UNITY_WEBGL && !UNITY_EDITOR
        SendToRaHost(payload);
#else
        Debug.Log($"[Editor Bridge Simulation]: {payload}");
#endif
    }
}`,
    'RaMemorySync.cs': `using System;
using System.Collections;
using System.Text;
using UnityEngine;
using UnityEngine.Networking;

/// <summary>
/// Syncs player decisions, achievements, and game events to Ra's bridge and memory vault.
/// </summary>
public class RaMemorySync : MonoBehaviour
{
    public string bridgeEndpoint = "${cleanBase}/api/unity/bridge";
    public string apiAccessToken = "YOUR_RA_ACCESS_TOKEN";

    [Serializable]
    public class BridgePayload
    {
        public string eventType = "memory_sync";
        public string gameObject = "GameManager";
        public BridgeContent payload;
    }

    [Serializable]
    public class BridgeContent
    {
        public string content;
    }

    public void RecordGameAchievement(string title, string description)
    {
        string summary = $"Player milestone: {title} - {description}";
        StartCoroutine(PostBridgeEvent(summary));
    }

    private IEnumerator PostBridgeEvent(string memoryContent)
    {
        var bodyObj = new BridgePayload
        {
            eventType = "memory_sync",
            gameObject = gameObject.name,
            payload = new BridgeContent { content = memoryContent }
        };
        string json = JsonUtility.ToJson(bodyObj);

        using (UnityWebRequest req = new UnityWebRequest(bridgeEndpoint, "POST"))
        {
            byte[] bodyRaw = Encoding.UTF8.GetBytes(json);
            req.uploadHandler = new UploadHandlerRaw(bodyRaw);
            req.downloadHandler = new DownloadHandlerBuffer();
            req.SetRequestHeader("Content-Type", "application/json");
            if (!string.IsNullOrEmpty(apiAccessToken) && apiAccessToken != "YOUR_RA_ACCESS_TOKEN")
            {
                req.SetRequestHeader("X-Ra-Token", apiAccessToken);
            }

            yield return req.SendWebRequest();

            if (req.result == UnityWebRequest.Result.Success)
            {
                Debug.Log($"[RaMemorySync] Synchronized event: {memoryContent}");
            }
            else
            {
                Debug.LogWarning($"[RaMemorySync] Sync failed: {req.error}");
            }
        }
    }
}`,
  };
}

export function buildMultiEngineKits(baseUrl: string): {
  serverUrl: string;
  endpoints: { health: string; chat: string; bridge: string; csharpSdk: string };
  downloads: Array<{ id: string; label: string; url: string; description: string }>;
  scripts: Record<GameEngineId, Record<string, string>>;
} {
  const cleanBase = baseUrl.replace(/\/+$/, '');
  const unityScripts = buildUnityScripts(cleanBase);

  const godotBridge = `# RaBridge.gd — Godot 4.x GDScript connector for Ra AI
extends Node

@export var server_base_url: String = "${cleanBase}"
@export var access_token: String = ""

signal ra_reply_received(reply_text: String)
signal ra_bridge_ack(message: String)
signal ra_error(error_message: String)

var _http: HTTPRequest

func _ready() -> void:
\t_http = HTTPRequest.new()
\tadd_child(_http)
\t_http.request_completed.connect(_on_request_completed)

func ask_ra(prompt: String, npc_role: String = "In-game companion") -> void:
\tvar url := server_base_url + "/api/chat"
\tvar headers := PackedStringArray(["Content-Type: application/json"])
\tif access_token != "":
\t\theaders.append("X-Ra-Token: " + access_token)
\tvar body := JSON.stringify({
\t\t"message": "[" + npc_role + "] " + prompt,
\t\t"taskMode": "general"
\t})
\tvar err := _http.request(url, headers, HTTPClient.METHOD_POST, body)
\tif err != OK:
\t\temit_signal("ra_error", "HTTP request failed to start: %s" % err)

func send_game_event(event_type: String, content: String, source_node: String = "GameManager") -> void:
\tvar url := server_base_url + "/api/unity/bridge"
\tvar headers := PackedStringArray(["Content-Type: application/json"])
\tvar body := JSON.stringify({
\t\t"eventType": event_type,
\t\t"gameObject": source_node,
\t\t"payload": { "content": content }
\t})
\t_http.request(url, headers, HTTPClient.METHOD_POST, body)

func _on_request_completed(_result: int, response_code: int, _headers: PackedStringArray, body: PackedByteArray) -> void:
\tvar text := body.get_string_from_utf8()
\tif response_code >= 200 and response_code < 300:
\t\tvar parsed = JSON.parse_string(text)
\t\tif typeof(parsed) == TYPE_DICTIONARY:
\t\t\tif parsed.has("reply") or parsed.has("response"):
\t\t\t\temit_signal("ra_reply_received", str(parsed.get("reply", parsed.get("response", ""))))
\t\t\telif parsed.has("raResponse"):
\t\t\t\temit_signal("ra_bridge_ack", str(parsed["raResponse"]))
\telse:
\t\temit_signal("ra_error", "Server HTTP %d: %s" % [response_code, text])
`;

  const unrealHeader = `// RaHttpClient.h — Unreal Engine 5 UActorComponent starter for Ra AI
#pragma once

#include "CoreMinimal.h"
#include "Components/ActorComponent.h"
#include "HttpModule.h"
#include "Interfaces/IHttpRequest.h"
#include "Interfaces/IHttpResponse.h"
#include "Serialization/JsonSerializer.h"
#include "RaHttpClient.generated.h"

DECLARE_DYNAMIC_MULTICAST_DELEGATE_OneParam(FOnRaReplyReceived, const FString&, ReplyText);

UCLASS(ClassGroup=(Custom), meta=(BlueprintSpawnableComponent))
class YOURGAME_API URaHttpClient : public UActorComponent
{
\tGENERATED_BODY()

public:
\tUPROPERTY(EditAnywhere, BlueprintReadWrite, Category="Ra AI")
\tFString ServerBaseUrl = TEXT("${cleanBase}");

\tUPROPERTY(BlueprintAssignable, Category="Ra AI")
\tFOnRaReplyReceived OnReplyReceived;

\tUFUNCTION(BlueprintCallable, Category="Ra AI")
\tvoid AskRa(const FString& PlayerPrompt)
\t{
\t\tTSharedRef<IHttpRequest, ESPMode::ThreadSafe> Request = FHttpModule::Get().CreateRequest();
\t\tRequest->SetURL(ServerBaseUrl + TEXT("/api/chat"));
\t\tRequest->SetVerb(TEXT("POST"));
\t\tRequest->SetHeader(TEXT("Content-Type"), TEXT("application/json"));

\t\tTSharedPtr<FJsonObject> JsonObj = MakeShared<FJsonObject>();
\t\tJsonObj->SetStringField(TEXT("message"), PlayerPrompt);
\t\tJsonObj->SetStringField(TEXT("taskMode"), TEXT("general"));

\t\tFString OutputString;
\t\tTSharedRef<TJsonWriter<>> Writer = TJsonWriterFactory<>::Create(&OutputString);
\t\tFJsonSerializer::Serialize(JsonObj.ToSharedRef(), Writer);
\t\tRequest->SetContentAsString(OutputString);

\t\tRequest->OnProcessRequestComplete().BindLambda([this](FHttpRequestPtr Req, FHttpResponsePtr Res, bool bSuccess)
\t\t{
\t\t\tif (bSuccess && Res.IsValid() && EHttpResponseCodes::IsOk(Res->GetResponseCode()))
\t\t\t{
\t\t\t\tTSharedPtr<FJsonObject> Parsed;
\t\t\t\tTSharedRef<TJsonReader<>> Reader = TJsonReaderFactory<>::Create(Res->GetContentAsString());
\t\t\t\tif (FJsonSerializer::Deserialize(Reader, Parsed) && Parsed.IsValid())
\t\t\t\t{
\t\t\t\t\tFString Reply;
\t\t\t\t\tif (Parsed->TryGetStringField(TEXT("reply"), Reply) || Parsed->TryGetStringField(TEXT("response"), Reply))
\t\t\t\t\t{
\t\t\t\t\t\tOnReplyReceived.Broadcast(Reply);
\t\t\t\t\t}
\t\t\t\t}
\t\t\t}
\t\t});
\t\tRequest->ProcessRequest();
\t}
};
`;

  const threeStarter = `// RaThreeBridge.ts — Three.js / WebGL game connector for Ra AI
export async function askRaInGame(prompt: string, baseUrl = "${cleanBase}") {
  const res = await fetch(\`\${baseUrl}/api/chat\`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ message: prompt, taskMode: "general" }),
  });
  if (!res.ok) throw new Error(\`Ra chat failed: HTTP \${res.status}\`);
  return (await res.json()) as { reply: string; conversationId: string };
}

export async function sendGameEventToRa(
  eventType: string,
  content: string,
  gameObject = "SceneController",
  baseUrl = "${cleanBase}"
) {
  const res = await fetch(\`\${baseUrl}/api/unity/bridge\`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ eventType, gameObject, payload: { content } }),
  });
  if (!res.ok) throw new Error(\`Bridge failed: HTTP \${res.status}\`);
  return await res.json();
}
`;

  return {
    serverUrl: cleanBase,
    endpoints: {
      health: `${cleanBase}/api/health`,
      chat: `${cleanBase}/api/chat`,
      bridge: `${cleanBase}/api/unity/bridge`,
      csharpSdk: `${cleanBase}/api/unity/csharp-sdk`,
    },
    downloads: [
      {
        id: 'unity_upm',
        label: 'Unity Package (com.ra.ai.tar.gz)',
        url: '/unity/com.ra.ai.tar.gz',
        description: 'Import via Unity Package Manager -> Add package from tarball.',
      },
      {
        id: 'unity_assets',
        label: 'Unity Starter Scripts & Assets (.zip)',
        url: '/unity/ra_unity_assets.zip',
        description: 'Drag-and-drop C# scripts and starter setup assets into Assets/.',
      },
    ],
    scripts: {
      unity: unityScripts,
      godot: { 'RaBridge.gd': godotBridge },
      unreal: { 'RaHttpClient.h': unrealHeader },
      threejs: { 'RaThreeBridge.ts': threeStarter },
    },
  };
}

const ENGINE_SPEC: Record<
  GameEngineId,
  { label: string; language: string; defaultExt: string; instructions: string }
> = {
  unity: {
    label: 'Unity (C# MonoBehaviour)',
    language: 'csharp',
    defaultExt: '.cs',
    instructions:
      'Generate clean, idiomatic Unity 2022.3 LTS / Unity 6 C# MonoBehaviour code using UnityEngine, serialized fields with [Header]/[Tooltip], safe null checks, and frame-rate-independent Update/FixedUpdate logic.',
  },
  unreal: {
    label: 'Unreal Engine 5 (C++ Actor/Component)',
    language: 'cpp',
    defaultExt: '.h',
    instructions:
      'Generate clean Unreal Engine 5 C++ header/implementation code using UCLASS/UPROPERTY/UFUNCTION macros ready for Blueprint exposure, with clear setup notes.',
  },
  godot: {
    label: 'Godot 4 (GDScript)',
    language: 'gdscript',
    defaultExt: '.gd',
    instructions:
      'Generate typed Godot 4 GDScript using @export properties, signals, _ready(), and _physics_process(delta) / _process(delta).',
  },
  threejs: {
    label: 'Three.js / WebGL (TypeScript)',
    language: 'typescript',
    defaultExt: '.ts',
    instructions:
      'Generate clean typed Three.js TypeScript module code using delta-time updates, proper geometry/material disposal notes, and modular exports.',
  },
};

export async function generateEngineScript(params: {
  engine: GameEngineId;
  prompt: string;
  includeRaBridge?: boolean;
  baseUrl: string;
}): Promise<GeneratedGameScript> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY is not configured on the server. Add your Gemini API key in Settings > Secrets to generate engine scripts.'
    );
  }

  const cleanPrompt = params.prompt.trim();
  if (cleanPrompt.length < 6) {
    throw new Error('Describe the game mechanic, system, or NPC behavior you want to build.');
  }

  const spec = ENGINE_SPEC[params.engine] || ENGINE_SPEC.unity;
  const cleanBase = params.baseUrl.replace(/\/+$/, '');
  const t0 = Date.now();

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  const bridgeBlock = params.includeRaBridge
    ? `Include clean integration wiring that connects this game system to Ra's live endpoints at "${cleanBase}/api/chat" (for dynamic AI dialogue/decisions) or "${cleanBase}/api/unity/bridge" (POST JSON { eventType, gameObject, payload: { content } }). Never hardcode real secret keys; expose an optional accessToken field defaulting to empty string.`
    : 'Keep this as a self-contained game engine system script with zero external web dependencies unless asked.';

  const fullPrompt = [
    `Target Game Engine: ${spec.label}`,
    spec.instructions,
    bridgeBlock,
    '',
    `Developer Request: "${cleanPrompt}"`,
    '',
    `Produce a complete, drop-in ${spec.language} script with filename ending in ${spec.defaultExt}, plus Inspector/Editor properties and step-by-step setup instructions.`,
  ].join('\n');

  const modelsToTry = geminiQuotaGuard.pickPreferredModels([
    'gemini-3.1-flash-lite',
    'gemini-4-hydrogen',
  ]);
  if (modelsToTry.length === 0) {
    throw new Error(geminiQuotaGuard.getCooldownNotice(['gemini-3.1-flash-lite', 'gemini-4-hydrogen']));
  }
  let lastErr: unknown = null;

  for (const model of modelsToTry) {
    try {
      const response = await ai.models.generateContent({
        model,
        contents: fullPrompt,
        config: {
          thinkingConfig:
            model === 'gemini-4-hydrogen'
              ? { thinkingLevel: ThinkingLevel.LOW }
              : { thinkingLevel: ThinkingLevel.MINIMAL },
          systemInstruction:
            'You are a senior game systems engineer specializing in Unity C#, Unreal Engine 5 C++, Godot 4 GDScript, and Three.js. Write complete, compiling, copy-paste-ready code without placeholders or TODO stubs.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: {
                type: Type.STRING,
                description: 'Short 3-6 word feature title.',
              },
              fileName: {
                type: Type.STRING,
                description: `Valid filename ending in ${spec.defaultExt} (no spaces).`,
              },
              summary: {
                type: Type.STRING,
                description: '1-2 concise sentences explaining how the script works.',
              },
              code: {
                type: Type.STRING,
                description: 'Complete, ready-to-compile source file.',
              },
              inspectorProperties: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: '3-5 key tunable properties exposed in the engine Inspector/Editor.',
              },
              setupSteps: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: '3-5 clear step-by-step instructions to attach and test in the engine.',
              },
            },
            required: ['title', 'fileName', 'summary', 'code', 'inspectorProperties', 'setupSteps'],
          },
        },
      });

      const parsed = JSON.parse((response.text || '{}').trim());
      if (!parsed?.code || typeof parsed.code !== 'string') {
        throw new Error('Model returned an empty script payload.');
      }

      return {
        engine: params.engine,
        title: String(parsed.title || 'Generated Game Script').trim(),
        fileName: String(parsed.fileName || `RaGameSystem${spec.defaultExt}`)
          .trim()
          .replace(/\s+/g, ''),
        language: spec.language,
        summary: String(parsed.summary || '').trim(),
        code: parsed.code,
        inspectorProperties: Array.isArray(parsed.inspectorProperties)
          ? parsed.inspectorProperties.map((s: any) => String(s)).slice(0, 6)
          : [],
        setupSteps: Array.isArray(parsed.setupSteps)
          ? parsed.setupSteps.map((s: any) => String(s)).slice(0, 6)
          : [],
        modelUsed: model,
        latencyMs: Date.now() - t0,
      };
    } catch (err) {
      geminiQuotaGuard.recordQuotaError(model, err);
      lastErr = err;
    }
  }

  throw new Error(
    geminiQuotaGuard.formatReadableError(lastErr, 'Failed to generate game engine script.')
  );
}
