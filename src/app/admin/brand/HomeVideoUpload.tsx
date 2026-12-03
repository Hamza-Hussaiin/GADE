"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  getHomeVideoUploadSignatureAction,
  saveHomeVideoUrlAction,
  uploadHomeVideoAction,
} from "./actions";

/**
 * Home page video upload (owner request, 2026-12-03) — the same two
 * routes as the product video upload: on the live site the browser
 * sends the file straight to Cloudinary with a server-issued
 * signature (a video would never fit through the host's request
 * cap), and the server accepts the returned URL only after checking
 * it belongs to this store's cloud. On local storage it is an
 * ordinary form post, capped at 25 MB.
 */
const MAX_DIRECT_BYTES = 100 * 1024 * 1024;

const inputClass =
  "w-full border border-charcoal/40 bg-white px-3 py-2 text-sm text-charcoal focus:border-black focus:outline-none";
const buttonClass =
  "bg-black px-4 py-2 text-sm font-medium text-white disabled:opacity-50";

export default function HomeVideoUpload({
  direct,
  hasVideo,
}: {
  direct: boolean;
  hasVideo: boolean;
}) {
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!direct) {
    return (
      <form
        action={uploadHomeVideoAction}
        encType="multipart/form-data"
        className="mt-4 flex flex-col gap-3"
      >
        <div>
          <label htmlFor="home-video" className="text-sm text-charcoal">
            Upload a video (MP4, WebM or MOV, max 25 MB)
          </label>
          <input
            id="home-video"
            name="video"
            type="file"
            accept="video/mp4,video/webm,video/quicktime"
            required
            className={inputClass}
          />
        </div>
        <div>
          <button type="submit" className={buttonClass}>
            {hasVideo ? "Replace video" : "Upload video"}
          </button>
        </div>
      </form>
    );
  }

  async function uploadDirect() {
    const file = fileRef.current?.files?.[0];
    if (!file) {
      setError("Choose a video file first.");
      return;
    }
    if (file.size > MAX_DIRECT_BYTES) {
      setError("Video file is too large (maximum 100 MB).");
      return;
    }
    setBusy(true);
    setError(null);
    setStatus("Preparing the upload…");
    try {
      const signed = await getHomeVideoUploadSignatureAction();
      if (!signed) {
        throw new Error(
          "Cloudinary is not connected on the server, so the direct upload is unavailable.",
        );
      }
      setStatus("Uploading the video… this can take a moment.");
      const form = new FormData();
      form.set("file", file);
      form.set("api_key", signed.apiKey);
      form.set("timestamp", signed.timestamp);
      form.set("folder", signed.folder);
      form.set("signature", signed.signature);
      const response = await fetch(
        `https://api.cloudinary.com/v1_1/${signed.cloudName}/video/upload`,
        { method: "POST", body: form },
      );
      const result = (await response.json().catch(() => null)) as {
        secure_url?: string;
        error?: { message?: string };
      } | null;
      if (!response.ok || !result?.secure_url) {
        throw new Error(
          result?.error?.message ?? "Cloudinary refused the upload.",
        );
      }
      setStatus("Saving…");
      const saved = await saveHomeVideoUrlAction(result.secure_url);
      if (!saved.ok) {
        throw new Error(saved.error ?? "The video could not be saved.");
      }
      setStatus("Video uploaded.");
      router.refresh();
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : "The upload failed.",
      );
      setStatus(null);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-4 flex flex-col gap-3">
      <div>
        <label htmlFor="home-video" className="text-sm text-charcoal">
          Upload a video (MP4, WebM or MOV, max 100 MB)
        </label>
        <input
          id="home-video"
          ref={fileRef}
          type="file"
          accept="video/mp4,video/webm,video/quicktime"
          className={inputClass}
        />
      </div>
      {status ? <p className="text-sm text-charcoal">{status}</p> : null}
      {error ? <p className="text-sm text-black">{error}</p> : null}
      <div>
        <button
          type="button"
          onClick={() => void uploadDirect()}
          disabled={busy}
          className={buttonClass}
        >
          {busy ? "Uploading…" : hasVideo ? "Replace video" : "Upload video"}
        </button>
      </div>
    </div>
  );
}
