using System;
using System.Collections;
using System.Text;
using UnityEngine;
using UnityEngine.Networking;

namespace Ra.AI
{
    /// <summary>
    /// Communicates with Ra's multimodal Gemini endpoints from Unity.
    /// </summary>
    public class RaApiClient : MonoBehaviour
    {
        public string serverBaseUrl = "https://ais-dev-tkmml6fszhpsaiyzmuoxsk-534197770249.us-west1.run.app";
        public string apiAccessToken = "ra_master_key_2026";

        [System.Serializable]
        public class ChatPayload
        {
            public string message;
            public string modelId = "gemini-3.8-flash";
            public string taskMode = "general";
        }

        [System.Serializable]
        public class ChatResponse
        {
            public string response;
            public string modelId;
            public int latencyMs;
        }

        public void SendChatMessage(string userText, Action<string, string> onComplete)
        {
            StartCoroutine(PostChat(userText, onComplete));
        }

        private IEnumerator PostChat(string text, Action<string, string> onComplete)
        {
            string url = $"{serverBaseUrl}/api/chat";
            string bodyJson = JsonUtility.ToJson(new ChatPayload { message = text });

            using (UnityWebRequest req = new UnityWebRequest(url, "POST"))
            {
                byte[] raw = Encoding.UTF8.GetBytes(bodyJson);
                req.uploadHandler = new UploadHandlerRaw(raw);
                req.downloadHandler = new DownloadHandlerBuffer();
                req.SetRequestHeader("Content-Type", "application/json");
                req.SetRequestHeader("X-Ra-Token", apiAccessToken);

                yield return req.SendWebRequest();

                if (req.result == UnityWebRequest.Result.Success)
                {
                    ChatResponse res = JsonUtility.FromJson<ChatResponse>(req.downloadHandler.text);
                    onComplete?.Invoke(res.response, res.modelId);
                }
                else
                {
                    onComplete?.Invoke($"[Error]: {req.error}", "error");
                }
            }
        }

        public void TranscribeAudio(string base64Wav, Action<string> onResult)
        {
            StartCoroutine(PostTranscribe(base64Wav, onResult));
        }

        private IEnumerator PostTranscribe(string base64Wav, Action<string> onResult)
        {
            string url = $"{serverBaseUrl}/api/ai/transcribe";
            string json = "{\\"audio\\":\\"" + base64Wav + "\\",\\"mimeType\\":\\"audio/wav\\"}";

            using (UnityWebRequest req = new UnityWebRequest(url, "POST"))
            {
                byte[] raw = Encoding.UTF8.GetBytes(json);
                req.uploadHandler = new UploadHandlerRaw(raw);
                req.downloadHandler = new DownloadHandlerBuffer();
                req.SetRequestHeader("Content-Type", "application/json");

                yield return req.SendWebRequest();

                if (req.result == UnityWebRequest.Result.Success)
                {
                    onResult?.Invoke(req.downloadHandler.text);
                }
                else
                {
                    onResult?.Invoke($"Transcription error: {req.error}");
                }
            }
        }
    }
}
