
"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { uploadJournalMediaFragment } from "@/components/journals/media-fragment-upload";

type MediaType = "image" | "audio";

type Props = {
  journalId: string | null;
  sequenceNo: number;
  onMediaSaved?: () => void;
  ensureJournalId?: () => Promise<string>;
  onBusyChange?: (busy: boolean) => void;
};

export function MediaFragmentEditor({
  journalId,
  sequenceNo,
  onMediaSaved,
  ensureJournalId,
  onBusyChange
}: Props) {
  const [mediaType, setMediaType] = useState<MediaType>("image");
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [isRecording, setIsRecording] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [isCameraOpen, setIsCameraOpen] = useState(false);
  const [isCameraReady, setIsCameraReady] = useState(false);
  const [isStartingDevice, setIsStartingDevice] = useState(false);
  const [isCapturing, setIsCapturing] = useState(false);
  const [isProcessingRecording, setIsProcessingRecording] =
    useState(false);

  const [isCapturedPhoto, setIsCapturedPhoto] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const cameraStreamRef = useRef<MediaStream | null>(null);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const mountedRef = useRef(false);

  const controlsBusy =
    isUploading ||
    isRecording ||
    isCameraOpen ||
    isStartingDevice ||
    isCapturing ||
    isProcessingRecording;

  useEffect(() => {
    onBusyChange?.(controlsBusy);

    return () => {
      onBusyChange?.(false);
    };
  }, [controlsBusy, onBusyChange]);

  // Release preview URLs when replaced or removed.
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

  function stopCameraStream() {
    cameraStreamRef.current?.getTracks().forEach((track) =>
      track.stop()
    );

    cameraStreamRef.current = null;

    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }

  // Release camera and microphone when leaving the editor.
  useEffect(() => {
    mountedRef.current = true;

    return () => {
      mountedRef.current = false;

      const recorder = recorderRef.current;

      if (recorder) {
        recorder.onstop = null;
        recorder.ondataavailable = null;
        recorder.onerror = null;

        if (recorder.state !== "inactive") {
          recorder.stop();
        }
      }

      stopStream();
      stopCameraStream();
    };
  }, []);

  // Connect the camera stream after the video element mounts.
  useEffect(() => {
    if (!isCameraOpen || !videoRef.current) {
      return;
    }

    const video = videoRef.current;
    video.srcObject = cameraStreamRef.current;

    void video.play().catch(() => {
      if (mountedRef.current) {
        setError("Unable to start the camera preview.");
      }
    });
  }, [isCameraOpen]);

  function clearPreview() {
    setFile(null);
    setPreviewUrl(null);
    setIsCapturedPhoto(false);
  }

  function selectFile(
    selectedFile: File,
    type: MediaType,
    capturedPhoto = false
  ) {
    const maxSize = 20 * 1024 * 1024;

    setSuccess("");

    if (selectedFile.size === 0) {
      setError("The selected file is empty.");
      return;
    }

    if (selectedFile.size > maxSize) {
      setError("Files must be 20 MB or smaller.");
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
    setIsCapturedPhoto(capturedPhoto);
  }

  // Open the laptop or mobile camera.
  async function startCamera() {
    if (controlsBusy) return;

    setError("");
    setSuccess("");
    setIsStartingDevice(true);
    setIsCameraReady(false);

    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        setError(
          "Camera access is unavailable. Use HTTPS or localhost."
        );
        return;
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: "environment" },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      });

      if (!mountedRef.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }

      cameraStreamRef.current = stream;
      setIsCameraOpen(true);
    } catch (cameraError) {
      stopCameraStream();

      if (!mountedRef.current) return;

      if (
        cameraError instanceof DOMException &&
        cameraError.name === "NotAllowedError"
      ) {
        setError(
          "Camera permission was denied. Allow camera access in your browser."
        );
      } else if (
        cameraError instanceof DOMException &&
        cameraError.name === "NotFoundError"
      ) {
        setError("No camera was found on this device.");
      } else {
        setError(
          "Unable to open the camera. Check whether another application is using it."
        );
      }
    } finally {
      if (mountedRef.current) {
        setIsStartingDevice(false);
      }
    }
  }

  function closeCamera() {
    stopCameraStream();
    setIsCameraOpen(false);
    setIsCameraReady(false);
  }

  // Capture a still photo from the live video stream.
  async function capturePhoto() {
    const video = videoRef.current;

    if (
      !video ||
      !video.videoWidth ||
      !video.videoHeight ||
      isCapturing
    ) {
      setError("The camera is not ready yet.");
      return;
    }

    setError("");
    setIsCapturing(true);

    try {
      const canvas = document.createElement("canvas");

      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;

      const context = canvas.getContext("2d");

      if (!context) {
        throw new Error("Unable to initialize photo capture.");
      }

      context.drawImage(
        video,
        0,
        0,
        canvas.width,
        canvas.height
      );

      const blob = await new Promise<Blob | null>((resolve) => {
        canvas.toBlob(resolve, "image/jpeg", 0.9);
      });

      if (!mountedRef.current) return;

      if (!blob) {
        throw new Error("Unable to capture photo.");
      }

      const capturedFile = new File(
        [blob],
        `photo-${Date.now()}.jpg`,
        { type: "image/jpeg" }
      );

      closeCamera();
      selectFile(capturedFile, "image", true);
    } catch {
      if (mountedRef.current) {
        setError("Unable to capture the photo. Please try again.");
      }
    } finally {
      if (mountedRef.current) {
        setIsCapturing(false);
      }
    }
  }

  // Record audio using the microphone.
  async function startRecording() {
    if (controlsBusy) return;

    setError("");
    setSuccess("");
    setIsStartingDevice(true);

    try {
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

      if (!mountedRef.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }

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
        stopStream();
        recorderRef.current = null;

        if (!mountedRef.current) return;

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

        setIsRecording(false);
        setIsProcessingRecording(false);
      };

      recorder.onerror = () => {
        recorder.onstop = null;
        recorder.ondataavailable = null;

        stopStream();
        recorderRef.current = null;

        if (mountedRef.current) {
          setIsRecording(false);
          setIsProcessingRecording(false);
          setError("Audio recording failed. Please try again.");
        }
      };

      recorder.start();
      setIsRecording(true);
    } catch {
      stopStream();

      if (mountedRef.current) {
        setError(
          "Microphone permission was denied or recording failed."
        );
      }
    } finally {
      if (mountedRef.current) {
        setIsStartingDevice(false);
      }
    }
  }

  function stopRecording() {
    if (recorderRef.current?.state === "recording") {
      setIsProcessingRecording(true);
      recorderRef.current.stop();
    }

    setIsRecording(false);
  }

  async function handleUseMedia() {
    if (controlsBusy) return;

    if (!file) {
      setError("Please select or record a file first.");
      return;
    }

    setIsUploading(true);
    setError("");
    setSuccess("");

    try {
      const resolvedJournalId =
        ensureJournalId
          ? await ensureJournalId()
          : journalId;

      if (!resolvedJournalId) {
        setError("Unable to prepare the journal draft.");
        return;
      }

      const result = await uploadJournalMediaFragment({
        journalId: resolvedJournalId,
        file,
        type: mediaType,
        sequenceNo,
      });

      if (!mountedRef.current) return;

      if (!result.success) {
        setError(result.error);
        return;
      }

      clearPreview();
      setSuccess("Media fragment saved successfully!");

      onMediaSaved?.();
    } catch {
      if (mountedRef.current) {
        setError("Unable to save media. Please try again.");
      }
    } finally {
      if (mountedRef.current) {
        setIsUploading(false);
      }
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
        <button
          type="button"
          onClick={startCamera}
          disabled={controlsBusy}
          className="rounded-full border px-5 py-3 disabled:opacity-50"
        >
          📷 Add Photo
        </button>

        <label
          className={`rounded-full border px-5 py-3 ${controlsBusy
            ? "cursor-not-allowed opacity-50"
            : "cursor-pointer"
            }`}
        >
          🖼️ Upload Image

          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="hidden"
            disabled={controlsBusy}
            onChange={(event) => {
              const selected = event.target.files?.[0];

              if (selected) {
                selectFile(selected, "image");
              }

              event.target.value = "";
            }}
          />
        </label>

        <label
          className={`rounded-full border px-5 py-3 ${controlsBusy
            ? "cursor-not-allowed opacity-50"
            : "cursor-pointer"
            }`}
        >
          🎵 Upload Audio

          <input
            type="file"
            accept="audio/webm,audio/mp4,audio/mpeg,audio/wav,audio/ogg"
            className="hidden"
            disabled={controlsBusy}
            onChange={(event) => {
              const selected = event.target.files?.[0];

              if (selected) {
                selectFile(selected, "audio");
              }

              event.target.value = "";
            }}
          />
        </label>

        {!isRecording ? (
          <button
            type="button"
            onClick={startRecording}
            disabled={controlsBusy}
            className="rounded-full bg-green-800 px-5 py-3 text-white disabled:opacity-50"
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

      {isStartingDevice && (
        <p role="status" className="text-sm text-muted-foreground">
          Waiting for device access...
        </p>
      )}

      {/* Live camera preview */}
      {isCameraOpen && (
        <div className="space-y-4 rounded-xl border p-4">
          <h3 className="font-semibold">
            Camera Preview
          </h3>

          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            onCanPlay={() => setIsCameraReady(true)}
            className="max-h-96 w-full rounded-xl bg-black object-contain"
          />

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={capturePhoto}
              disabled={!isCameraReady || isCapturing}
              className="rounded-full bg-green-800 px-5 py-3 font-semibold text-white disabled:opacity-50"
            >
              {isCapturing ? "Capturing..." : "Capture Photo"}
            </button>

            <button
              type="button"
              onClick={closeCamera}
              disabled={isCapturing}
              className="rounded-full border px-5 py-3 disabled:opacity-50"
            >
              Cancel Camera
            </button>
          </div>
        </div>
      )}

      {isRecording && (
        <div className="flex items-center gap-2 text-sm text-red-600">
          <span className="h-3 w-3 animate-pulse rounded-full bg-red-600" />
          Recording audio...
        </div>
      )}

      {isProcessingRecording && (
        <p role="status" className="text-sm text-muted-foreground">
          Preparing audio preview...
        </p>
      )}

      {/* Selected or captured media preview */}
      {previewUrl && !isCameraOpen && (
        <div className="space-y-4 rounded-xl border p-4">
          <h3 className="font-semibold">
            {mediaType === "image"
              ? "Photo Preview"
              : "Audio Preview"}
          </h3>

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

          <div className="flex flex-wrap gap-4">
            {mediaType === "image" && isCapturedPhoto && (
              <button
                type="button"
                onClick={startCamera}
                disabled={controlsBusy}
                className="rounded-full border px-4 py-2 text-sm font-medium disabled:opacity-50"
              >
                Retake Photo
              </button>
            )}

            <button
              type="button"
              onClick={clearPreview}
              disabled={controlsBusy}
              className="px-2 text-sm text-red-600 disabled:opacity-50"
            >
              Remove
            </button>
          </div>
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
        disabled={!file || controlsBusy}
        className="rounded-full bg-green-800 px-6 py-3 font-semibold text-white disabled:opacity-50"
      >
        {isUploading ? "Saving..." : "Save Media Fragment"}
      </button>
    </section>
  );
}
