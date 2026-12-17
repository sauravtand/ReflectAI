"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { uploadJournalMediaFragment } from "@/components/journals/media-fragment-upload";

type MediaType = "image" | "audio";

type Props = {
  journalId: string;
  sequenceNo: number;
  onMediaSaved?: () => void;
};

export function MediaFragmentEditor({
  journalId,
  sequenceNo,
  onMediaSaved,
}: Props) {
  const [mediaType, setMediaType] = useState<MediaType>("image");
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [isRecording, setIsRecording] = useState(false);

  const [isUploading, setIsUploading] = useState(false);
  const [success, setSuccess] = useState("");

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  useEffect(() => {
    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  function stopStream() {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
  }

  useEffect(() => {
    return () => {
      if (recorderRef.current?.state === "recording") {
        recorderRef.current.stop();
      }

      stopStream();
    };
  }, []);

  function selectFile(selectedFile: File, type: MediaType) {
    const maxSize = 20 * 1024 * 1024;

    if (selectedFile.size > maxSize) {
      setError("Files must be smaller than 20 MB.");
      return;
    }

    const allowedImageTypes = [
      "image/jpeg",
      "image/png",
      "image/webp",
    ];

    const allowedAudioTypes = [
      "audio/webm",
      "audio/mp4",
      "audio/mpeg",
      "audio/wav",
      "audio/ogg",
    ];

    const allowedTypes =
      type === "image" ? allowedImageTypes : allowedAudioTypes;

    if (!allowedTypes.includes(selectedFile.type)) {
      setError("Unsupported file format.");
      return;
    }

    setError("");
    setFile(selectedFile);
    setPreviewUrl(URL.createObjectURL(selectedFile));
    setMediaType(type);
  }

  async function startRecording() {
    try {
      setError("");

      if (!navigator.mediaDevices?.getUserMedia) {
        setError("Microphone recording is not supported.");
        return;
      }

      if (typeof MediaRecorder === "undefined") {
        setError("Audio recording is not supported.");
        return;
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
      });

      streamRef.current = stream;
      chunksRef.current = [];

      const mimeType = [
        "audio/webm",
        "audio/mp4",
      ].find((type) => MediaRecorder.isTypeSupported(type));

      if (!mimeType) {
        stopStream();
        setError("No supported audio recording format found.");
        return;
      }

      const recorder = new MediaRecorder(stream, {
        mimeType,
      });

      recorderRef.current = recorder;

      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };

      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, {
          type: mimeType,
        });

        const extension =
          mimeType === "audio/mp4" ? "m4a" : "webm";

        const recordedFile = new File(
          [blob],
          `voice-${Date.now()}.${extension}`,
          { type: mimeType }
        );

        selectFile(recordedFile, "audio");
        stopStream();
      };

      recorder.start();
      setIsRecording(true);
    } catch {
      stopStream();
      setError(
        "Microphone permission was denied or recording failed."
      );
    }
  }

  function stopRecording() {
    if (recorderRef.current?.state === "recording") {
      recorderRef.current.stop();
    }

    setIsRecording(false);
  }

  async function handleUseMedia() {
    if (!file) {
      setError("Please select or record a file first.");
      return;
    }

    setIsUploading(true);
    setError("");
    setSuccess("");

    try {
      const result = await uploadJournalMediaFragment({
        journalId,
        file,
        type: mediaType,
        sequenceNo,
      });

      if (!result.success) {
        setError(result.error);
        return;
      }

      setFile(null);
      setPreviewUrl(null);
      setSuccess("Media fragment saved successfully!");

      onMediaSaved?.();
    } catch {
      setError("Unable to save media. Please try again.");
    } finally {
      setIsUploading(false);
    }
  }

  return (
    <section className="space-y-5 rounded-xl border border-border p-6">
      <div>
        <h2 className="text-xl font-semibold">
          Add Photo or Voice Fragment
        </h2>

        <p className="mt-2 text-sm text-muted-foreground">
          Capture moments using your camera or microphone,
          or upload an existing file.
        </p>
      </div>

      <div className="flex flex-wrap gap-3">
        <label className="cursor-pointer rounded-full border px-5 py-3">
          📷 Add Photo
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            capture="environment"
            className="hidden"
            onChange={(event) => {
              const selected = event.target.files?.[0];
              if (selected) selectFile(selected, "image");
              event.target.value = "";
            }}
          />
        </label>

        <label className="cursor-pointer rounded-full border px-5 py-3">
          🖼️ Upload Image
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="hidden"
            onChange={(event) => {
              const selected = event.target.files?.[0];
              if (selected) selectFile(selected, "image");
              event.target.value = "";
            }}
          />
        </label>

        <label className="cursor-pointer rounded-full border px-5 py-3">
          🎵 Upload Audio
          <input
            type="file"
            accept="audio/webm,audio/mp4,audio/mpeg,audio/wav,audio/ogg"
            className="hidden"
            onChange={(event) => {
              const selected = event.target.files?.[0];
              if (selected) selectFile(selected, "audio");
              event.target.value = "";
            }}
          />
        </label>

        {!isRecording ? (
          <button
            type="button"
            onClick={startRecording}
            className="rounded-full bg-green-800 px-5 py-3 text-white"
          >
            🎤 Record Voice
          </button>
        ) : (
          <button
            type="button"
            onClick={stopRecording}
            className="rounded-full bg-red-700 px-5 py-3 text-white"
          >
            Stop Recording
          </button>
        )}
      </div>

      {previewUrl && (
        <div className="rounded-xl border p-4">
          {mediaType === "image" ? (
            <Image
              src={previewUrl}
              alt="Selected journal fragment"
              width={600}
              height={400}
              unoptimized
              className="max-h-72 w-auto rounded-lg object-contain"
            />
          ) : (
            <audio
              src={previewUrl}
              controls
              className="w-full"
            />
          )}

          <button
            type="button"
            onClick={() => {
              setFile(null);
              setPreviewUrl(null);
            }}
            className="mt-4 text-sm text-red-600"
          >
            Remove
          </button>
        </div>
      )}

      {error && (
        <p role="alert" className="text-sm text-red-600">
          {error}
        </p>
      )}

      {success && (
        <p role="status" className="text-sm text-green-700">
          {success}
        </p>
      )}

      <button
        type="button"
        onClick={handleUseMedia}
        disabled={!file || isRecording || isUploading}
        className="rounded-full bg-green-800 px-6 py-3 font-semibold text-white disabled:opacity-50"
      >
        {isUploading ? "Saving..." : "Save Media Fragment"}
      </button>
    </section>
  );
}