using System;
using System.Collections;
using UnityEngine;
using UnityEngine.Networking;

namespace Ra.AI
{
    /// <summary>
    /// Synchronizes Ra's Cloud SQL and Firestore memory vault with Unity.
    /// </summary>
    public class RaMemoryViewer : MonoBehaviour
    {
        public string memoryEndpoint = "https://ais-dev-tkmml6fszhpsaiyzmuoxsk-534197770249.us-west1.run.app/api/memories";

        [System.Serializable]
        public class MemoryItem
        {
            public string id;
            public string category;
            public string content;
            public string timestamp;
            public bool approved;
        }

        [System.Serializable]
        public class MemoryListResponse
        {
            public MemoryItem[] memories;
            public int total;
        }

        public void FetchMemories(Action<MemoryItem[]> callback)
        {
            StartCoroutine(FetchCoroutine(callback));
        }

        private IEnumerator FetchCoroutine(Action<MemoryItem[]> callback)
        {
            using (UnityWebRequest req = UnityWebRequest.Get(memoryEndpoint))
            {
                yield return req.SendWebRequest();
                if (req.result == UnityWebRequest.Result.Success)
                {
                    MemoryListResponse res = JsonUtility.FromJson<MemoryListResponse>(req.downloadHandler.text);
                    callback?.Invoke(res.memories);
                }
            }
        }
    }
}
