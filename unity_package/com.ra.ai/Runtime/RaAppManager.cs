using System;
using System.Collections;
using System.Collections.Generic;
using UnityEngine;
using UnityEngine.UI;

namespace Ra.AI
{
    /// <summary>
    /// Master Application Controller to run Ra as a complete standalone app on Android, iOS, or PC.
    /// </summary>
    public class RaAppManager : MonoBehaviour
    {
        public static RaAppManager Instance { get; private set; }

        [Header("Backend Connection")]
        [Tooltip("The live endpoint where your Ra instance is deployed")]
        public string raServerUrl = "https://ais-dev-tkmml6fszhpsaiyzmuoxsk-534197770249.us-west1.run.app";
        public string apiAccessToken = "ra_master_key_2026";

        [Header("Subsystems")]
        public RaApiClient apiClient;
        public RaVoiceRecorder voiceRecorder;
        public RaMemoryViewer memoryViewer;

        [Header("UI Views")]
        public GameObject chatScreen;
        public GameObject voiceScreen;
        public GameObject memoryScreen;
        public GameObject mapsScreen;
        public GameObject mediaScreen;

        void Awake()
        {
            if (Instance == null) Instance = this;
            else Destroy(gameObject);
            DontDestroyOnLoad(gameObject);
        }

        void Start()
        {
            Application.targetFrameRate = 60;
            Screen.sleepTimeout = SleepTimeout.NeverSleep;

            if (apiClient == null) apiClient = gameObject.AddComponent<RaApiClient>();
            if (voiceRecorder == null) voiceRecorder = gameObject.AddComponent<RaVoiceRecorder>();
            if (memoryViewer == null) memoryViewer = gameObject.AddComponent<RaMemoryViewer>();

            apiClient.serverBaseUrl = raServerUrl;
            apiClient.apiAccessToken = apiAccessToken;
            memoryViewer.memoryEndpoint = $"{raServerUrl}/api/memories";

            SwitchScreen("chat");
            Debug.Log($"[RaAppManager] Linked successfully to Ra at {raServerUrl}");
        }

        public void SwitchScreen(string screenName)
        {
            if (chatScreen) chatScreen.SetActive(screenName == "chat");
            if (voiceScreen) voiceScreen.SetActive(screenName == "voice");
            if (memoryScreen) memoryScreen.SetActive(screenName == "memory");
            if (mapsScreen) mapsScreen.SetActive(screenName == "maps");
            if (mediaScreen) mediaScreen.SetActive(screenName == "media");
        }
    }
}
