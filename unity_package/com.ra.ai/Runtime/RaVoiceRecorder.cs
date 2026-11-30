using System;
using System.IO;
using UnityEngine;

namespace Ra.AI
{
    /// <summary>
    /// Microphone recording and WAV audio encoding for gemini-3.5-transcribe in Unity.
    /// </summary>
    public class RaVoiceRecorder : MonoBehaviour
    {
        private AudioClip clip;
        private string device;
        public bool isRecording { get; private set; }

        void Start()
        {
            if (Microphone.devices.Length > 0)
            {
                device = Microphone.devices[0];
            }
        }

        public void StartRecording()
        {
            if (string.IsNullOrEmpty(device)) return;
            isRecording = true;
            clip = Microphone.Start(device, false, 15, 16000);
        }

        public byte[] StopAndEncodeWav()
        {
            if (!isRecording) return null;
            int pos = Microphone.GetPosition(device);
            Microphone.End(device);
            isRecording = false;

            if (pos <= 0) return null;

            float[] samples = new float[pos * clip.channels];
            clip.GetData(samples, 0);

            using (MemoryStream ms = new MemoryStream())
            using (BinaryWriter bw = new BinaryWriter(ms))
            {
                int byteRate = 16000 * clip.channels * 2;
                int dataSize = samples.Length * 2;

                bw.Write(new char[4] { 'R', 'I', 'F', 'F' });
                bw.Write(36 + dataSize);
                bw.Write(new char[4] { 'W', 'A', 'V', 'E' });
                bw.Write(new char[4] { 'f', 'm', 't', ' ' });
                bw.Write(16);
                bw.Write((short)1); // PCM
                bw.Write((short)clip.channels);
                bw.Write(16000);
                bw.Write(byteRate);
                bw.Write((short)(clip.channels * 2));
                bw.Write((short)16);
                bw.Write(new char[4] { 'd', 'a', 't', 'a' });
                bw.Write(dataSize);

                foreach (var s in samples)
                {
                    short val = (short)Mathf.Clamp(s * 32767f, -32768f, 32767f);
                    bw.Write(val);
                }
                return ms.ToArray();
            }
        }
    }
}
