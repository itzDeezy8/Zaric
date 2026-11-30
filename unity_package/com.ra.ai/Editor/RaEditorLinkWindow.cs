#if UNITY_EDITOR
using System;
using System.Text;
using UnityEditor;
using UnityEngine;
using UnityEngine.Networking;
using Ra.AI;

namespace Ra.AI.Editor
{
    /// <summary>
    /// Unity Editor Window allowing one-click linking between Unity and the Ra AI Server.
    /// Access via: Tools > Ra AI Companion > Link Ra App & Setup...
    /// </summary>
    public class RaEditorLinkWindow : EditorWindow
    {
        private string serverUrl = "https://ais-dev-tkmml6fszhpsaiyzmuoxsk-534197770249.us-west1.run.app";
        private string accessToken = "ra_master_key_2026";
        private string statusMessage = "Ready to link with Ra Server.";
        private MessageType statusType = MessageType.Info;
        private bool isTesting = false;

        [MenuItem("Tools/Ra AI Companion/Link Ra App & Setup...", false, 0)]
        public static void ShowWindow()
        {
            var window = GetWindow<RaEditorLinkWindow>("Ra AI Link");
            window.minSize = new Vector2(460, 360);
            window.Show();
        }

        private void OnGUI()
        {
            EditorGUILayout.Space(10);
            GUILayout.Label("Ra AI Cross-Platform Link", EditorStyles.boldLabel);
            EditorGUILayout.LabelField("Connect your Unity project directly to Ra's multimodal Gemini engine.", EditorStyles.wordWrappedMiniLabel);
            EditorGUILayout.Space(8);

            EditorGUILayout.BeginVertical(EditorStyles.helpBox);
            serverUrl = EditorGUILayout.TextField("Ra Server Base URL", serverUrl);
            accessToken = EditorGUILayout.TextField("Access Token", accessToken);
            EditorGUILayout.EndVertical();

            EditorGUILayout.Space(8);

            EditorGUILayout.BeginHorizontal();
            GUI.enabled = !isTesting;
            if (GUILayout.Button(isTesting ? "Testing Connection..." : "1. Test Link Connection", GUILayout.Height(32)))
            {
                TestServerConnection();
            }

            if (GUILayout.Button("2. Setup Scene Prefabs", GUILayout.Height(32)))
            {
                SetupSceneObjects();
            }
            GUI.enabled = true;
            EditorGUILayout.EndHorizontal();

            EditorGUILayout.Space(10);
            EditorGUILayout.HelpBox(statusMessage, statusType);

            EditorGUILayout.Space(10);
            GUILayout.Label("Target Platform Checklist", EditorStyles.boldLabel);
            EditorGUILayout.LabelField("• Android: Internet Permission enabled, Mic Permission for voice input", EditorStyles.miniLabel);
            EditorGUILayout.LabelField("• iOS: NSMicrophoneUsageDescription added in Info.plist", EditorStyles.miniLabel);
            EditorGUILayout.LabelField("• WebGL: CORS proxy handled automatically via Ra backend bridge", EditorStyles.miniLabel);
            EditorGUILayout.LabelField("• Windows/Mac: UnityWebRequest supports full TLS 1.3 streaming", EditorStyles.miniLabel);

            EditorGUILayout.Space(10);
            if (GUILayout.Button("Auto-Configure Project Settings for Mobile/Desktop"))
            {
                ConfigureSettings();
            }
        }

        private void TestServerConnection()
        {
            isTesting = true;
            statusMessage = "Pinging Ra server at " + serverUrl + "/api/health...";
            statusType = MessageType.Info;

            string url = serverUrl.TrimEnd('/') + "/api/health";
            var req = UnityWebRequest.Get(url);
            req.SetRequestHeader("X-Ra-Token", accessToken);
            var asyncOp = req.SendWebRequest();

            asyncOp.completed += (op) =>
            {
                isTesting = false;
                if (req.result == UnityWebRequest.Result.Success)
                {
                    statusMessage = $"[SUCCESS] Linked to Ra AI Engine!\nServer Response: {req.downloadHandler.text}";
                    statusType = MessageType.Info;
                }
                else
                {
                    statusMessage = $"[LINK FAILED]: {req.error}\nVerify the server URL and token, or check your internet connection.";
                    statusType = MessageType.Error;
                }
                req.Dispose();
                Repaint();
            };
        }

        private void SetupSceneObjects()
        {
            var existingManager = FindFirstObjectByType<RaAppManager>();
            if (existingManager != null)
            {
                statusMessage = "RaAppManager already exists in scene: " + existingManager.name;
                statusType = MessageType.Warning;
                Selection.activeGameObject = existingManager.gameObject;
                return;
            }

            GameObject root = new GameObject("Ra_AI_Application");
            var manager = root.AddComponent<RaAppManager>();
            var api = root.AddComponent<RaApiClient>();
            var voice = root.AddComponent<RaVoiceRecorder>();
            var mem = root.AddComponent<RaMemoryViewer>();

            api.serverBaseUrl = serverUrl;
            api.apiAccessToken = accessToken;
            manager.apiClient = api;
            manager.voiceRecorder = voice;
            manager.memoryViewer = mem;

            Selection.activeGameObject = root;
            Undo.RegisterCreatedObjectUndo(root, "Create Ra AI Application");

            statusMessage = "Created 'Ra_AI_Application' GameObject with RaAppManager, RaApiClient, and Audio subsystems.";
            statusType = MessageType.Info;
        }

        private void ConfigureSettings()
        {
            PlayerSettings.Android.forceInternetPermission = true;
            statusMessage = "Configured PlayerSettings: Internet permission enforced for Android/iOS.";
            statusType = MessageType.Info;
        }
    }
}
#endif
