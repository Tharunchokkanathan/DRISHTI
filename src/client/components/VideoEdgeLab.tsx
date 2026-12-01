import { useEffect, useRef, useState } from "react";
import { Download, Play, ScanEye, Square, Upload } from "lucide-react";
import {
  analyzeEdgeFramePixels,
  type EdgeFrameAnalysis,
} from "../../core/edgeVision.js";
import type {
  EdgePipelineMetrics,
  GeoreferencedDetection,
  UavTelemetry,
} from "../../core/types.js";

interface VideoEdgeLabProps {
  telemetry: UavTelemetry;
  detections: GeoreferencedDetection[];
  edgeMetrics: EdgePipelineMetrics;
  onAnalyzeUploadedImage: (base64: string, mime: "image/jpeg" | "image/png" | "image/webp") => Promise<void>;
  isAnalyzing: boolean;
}

export function VideoEdgeLab({
  telemetry,
  detections,
  edgeMetrics,
  onAnalyzeUploadedImage,
  isAnalyzing,
}: VideoEdgeLabProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const imageRef = useRef<HTMLImageElement | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);

  const [isPlaying, setIsPlaying] = useState(true);
  const [isRecording, setIsRecording] = useState(false);
  const [recordedUrl, setRecordedUrl] = useState<string | null>(null);
  const [mediaSource, setMediaSource] = useState<"sim" | "video" | "image">("sim");
  const [measuredFps, setMeasuredFps] = useState(edgeMetrics.fps);
  const [uploadNotice, setUploadNotice] = useState<string | null>(null);
  const prevPixelsRef = useRef<Uint8ClampedArray | null>(null);
  const [frameStats, setFrameStats] = useState<EdgeFrameAnalysis>({
    pixelDeltaPct: 12.4,
    shouldEscalateKeyframe: true,
    waterCoveragePct: 38.2,
    dominantHotspotNorm: null,
    sampledPixels: 0,
  });

  useEffect(() => {
    const sampleTimer = window.setInterval(() => {
      const canvas = canvasRef.current;
      if (!canvas || !isPlaying) return;
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (!ctx) return;

      try {
        const snapshot = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const analysis = analyzeEdgeFramePixels(
          snapshot.data,
          prevPixelsRef.current,
          canvas.width,
          canvas.height
        );
        prevPixelsRef.current = new Uint8ClampedArray(snapshot.data);
        setFrameStats(analysis);
      } catch {
        setUploadNotice("Canvas frame sampling paused due to source read guard.");
      }
    }, 1500);

    return () => window.clearInterval(sampleTimer);
  }, [isPlaying]);

  async function scanCurrentFrameWithGemini() {
    const canvas = canvasRef.current;
    if (!canvas) return;
    try {
      const dataUrl = canvas.toDataURL("image/jpeg", 0.82);
      const base64 = dataUrl.split(",")[1];
      if (!base64) return;
      setUploadNotice("Sending active UAV keyframe to Gemini Perception Agent...");
      await onAnalyzeUploadedImage(base64, "image/jpeg");
      setUploadNotice("Gemini Vision completed keyframe object & flood scan.");
    } catch (err) {
      setUploadNotice(
        err instanceof Error ? err.message : "Unable to capture frame for Gemini scan."
      );
    }
  }

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let animId = 0;
    let tick = 0;
    let lastTimestamp = performance.now();
    let frameCounter = 0;

    const renderFrame = (now: number) => {
      if (isPlaying) {
        tick += 1;
      }

      frameCounter += 1;
      if (now - lastTimestamp >= 600) {
        const fps = Number(((frameCounter * 1000) / (now - lastTimestamp)).toFixed(1));
        setMeasuredFps(fps);
        frameCounter = 0;
        lastTimestamp = now;
      }

      const w = canvas.width;
      const h = canvas.height;

      if (mediaSource === "video" && videoRef.current && videoRef.current.readyState >= 2) {
        ctx.drawImage(videoRef.current, 0, 0, w, h);
      } else if (mediaSource === "image" && imageRef.current) {
        ctx.drawImage(imageRef.current, 0, 0, w, h);
      } else {
        // Deterministic UAV flight canvas stream
        const driftX = Math.sin(tick * 0.015) * 14;
        const driftY = Math.cos(tick * 0.012) * 8;

        ctx.fillStyle = "#18242B";
        ctx.fillRect(0, 0, w, h);

        // Simulated floodwater river corridor + rooftops
        ctx.fillStyle = "#1E3F4A";
        ctx.beginPath();
        ctx.ellipse(w * 0.5 + driftX, h * 0.55 + driftY, 270, 130, 0.1, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = "#2E3B42";
        ctx.fillRect(110 + driftX, 95 + driftY, 140, 90);
        ctx.fillRect(490 + driftX, 70 + driftY, 160, 100);
        ctx.fillRect(280 + driftX, 240 + driftY, 210, 44);
      }

      // Draw live edge-detected bounding boxes + WGS84 georeferenced tags
      const offsetJitter = mediaSource === "sim" ? Math.sin(tick * 0.015) * 8 : 0;
      for (const det of detections) {
        const [ymin, xmin, ymax, xmax] = det.bboxNorm;
        const x = (xmin / 1000) * w + offsetJitter;
        const y = (ymin / 1000) * h;
        const bw = ((xmax - xmin) / 1000) * w;
        const bh = ((ymax - ymin) / 1000) * h;

        const stroke =
          det.severity === "catastrophic"
            ? "#EF4444"
            : det.severity === "major"
              ? "#F59E0B"
              : "#10B981";
        ctx.strokeStyle = stroke;
        ctx.lineWidth = 2.5;
        ctx.strokeRect(x, y, bw, bh);

        const label = `${det.objectClass.toUpperCase()} ${Math.round(det.confidence * 100)}% | ${det.groundCoord.lat.toFixed(4)},${det.groundCoord.lon.toFixed(4)}`;
        ctx.font = "600 11px IBM Plex Mono, monospace";
        const labelW = ctx.measureText(label).width + 10;
        ctx.fillStyle = "rgba(11, 18, 22, 0.88)";
        ctx.fillRect(x, Math.max(24, y - 20), labelW, 18);
        ctx.fillStyle = "#EDF2F7";
        ctx.fillText(label, x + 5, Math.max(37, y - 7));
      }

      // Edge Telemetry HUD strip
      ctx.fillStyle = "rgba(11, 18, 22, 0.86)";
      ctx.fillRect(0, 0, w, 24);
      ctx.fillStyle = "#10B981";
      ctx.font = "600 11px IBM Plex Mono, monospace";
      ctx.fillText(
        `UAV GNSS ${telemetry.gnss.lat.toFixed(5)}, ${telemetry.gnss.lon.toFixed(5)} | ALT ${telemetry.gnss.altitudeAGL_m}m | PITCH ${telemetry.orientation.pitchDeg}deg | EDGE INT8`,
        10,
        16
      );

      animId = requestAnimationFrame(renderFrame);
    };

    animId = requestAnimationFrame(renderFrame);
    return () => cancelAnimationFrame(animId);
  }, [isPlaying, mediaSource, detections, telemetry]);

  function handleFileUpload(file: File | undefined) {
    if (!file) return;
    setUploadNotice(null);

    if (file.type.startsWith("video/")) {
      const url = URL.createObjectURL(file);
      if (videoRef.current) {
        videoRef.current.src = url;
        videoRef.current.loop = true;
        void videoRef.current.play();
      }
      setMediaSource("video");
      setUploadNotice(`Loaded UAV video stream: ${file.name}`);
      return;
    }

    if (
      file.type === "image/jpeg" ||
      file.type === "image/png" ||
      file.type === "image/webp"
    ) {
      const reader = new FileReader();
      reader.onload = async () => {
        const result = String(reader.result || "");
        const img = new Image();
        img.onload = () => {
          imageRef.current = img;
          setMediaSource("image");
        };
        img.src = result;

        const base64 = result.split(",")[1];
        if (base64 && base64.length <= 2_400_000) {
          setUploadNotice(`Analyzing ${file.name} with Gemini Perception Agent...`);
          await onAnalyzeUploadedImage(
            base64,
            file.type as "image/jpeg" | "image/png" | "image/webp"
          );
          setUploadNotice(`Georeferenced detections updated from ${file.name}.`);
        } else {
          setUploadNotice(`Loaded ${file.name} locally (over 2.4MB upload cap for cloud API).`);
        }
      };
      reader.readAsDataURL(file);
    }
  }

  function startRecording() {
    const canvas = canvasRef.current;
    if (!canvas || typeof MediaRecorder === "undefined") return;
    if (recordedUrl) URL.revokeObjectURL(recordedUrl);
    setRecordedUrl(null);

    const stream = canvas.captureStream(24);
    const mimeType = MediaRecorder.isTypeSupported("video/webm;codecs=vp9")
      ? "video/webm;codecs=vp9"
      : "video/webm";
    const recorder = new MediaRecorder(stream, { mimeType });
    const chunks: Blob[] = [];

    recorder.ondataavailable = (ev) => {
      if (ev.data.size > 0) chunks.push(ev.data);
    };
    recorder.onstop = () => {
      const blob = new Blob(chunks, { type: "video/webm" });
      setRecordedUrl(URL.createObjectURL(blob));
      setIsRecording(false);
    };

    recorderRef.current = recorder;
    recorder.start();
    setIsRecording(true);
  }

  function stopRecording() {
    recorderRef.current?.stop();
  }

  return (
    <section className="panel" aria-labelledby="edge-video-heading">
      <div className="panel-header">
        <h2 id="edge-video-heading" className="panel-title">
          Edge-Optimized UAV Video Analytics &amp; Annotated Export
        </h2>
        <div className="header-controls">
          <button
            type="button"
            aria-pressed={isPlaying}
            className="btn"
            onClick={() => setIsPlaying((p) => !p)}
          >
            {isPlaying ? <Square size={15} aria-hidden="true" /> : <Play size={15} aria-hidden="true" />}
            {isPlaying ? "Pause Stream" : "Resume Stream"}
          </button>

          <label className="btn">
            <Upload size={15} aria-hidden="true" />
            <span>{isAnalyzing ? "Analyzing..." : "Upload UAV Video / Frame"}</span>
            <input
              type="file"
              accept="video/*,image/jpeg,image/png,image/webp"
              className="sr-only"
              onChange={(e) => handleFileUpload(e.target.files?.[0])}
            />
          </label>

          <button
            type="button"
            className="btn"
            disabled={isAnalyzing}
            onClick={() => void scanCurrentFrameWithGemini()}
          >
            <ScanEye size={15} aria-hidden="true" />
            Scan Frame (Gemini)
          </button>

          {!isRecording ? (
            <button type="button" className="btn btn-primary" onClick={startRecording}>
              Record Annotated WebM
            </button>
          ) : (
            <button type="button" className="btn" onClick={stopRecording}>
              Stop &amp; Save Video
            </button>
          )}
        </div>
      </div>

      <div className="panel-body">
        <div className="telemetry-strip telemetry-strip--spaced">
          <div className="telemetry-cell">
            <div className="telemetry-label">Edge Platform Target</div>
            <div className="telemetry-value">{edgeMetrics.hardwareProfile}</div>
          </div>
          <div className="telemetry-cell">
            <div className="telemetry-label">Live Edge Render Rate</div>
            <div className="telemetry-value mono-telemetry">{measuredFps} FPS</div>
          </div>
          <div className="telemetry-cell">
            <div className="telemetry-label">Pixel Delta &amp; Water Index</div>
            <div className="telemetry-value mono-telemetry">
              &Delta;{frameStats.pixelDeltaPct}% · H2O {frameStats.waterCoveragePct}%{" "}
              {frameStats.shouldEscalateKeyframe ? "(KEYFRAME)" : "(SKIP)"}
            </div>
          </div>
        </div>

        {uploadNotice && (
          <output className="status-pill status-pill--verified status-banner">
            {uploadNotice}
          </output>
        )}

        <video ref={videoRef} className="sr-only" aria-hidden="true" muted playsInline />

        <canvas
          ref={canvasRef}
          width={860}
          height={440}
          className="canvas-stage"
          aria-label="Annotated UAV video stream with real-time bounding boxes and georeferenced coordinates"
        />

        {recordedUrl && (
          <div className="download-row">
            <a
              href={recordedUrl}
              download="drishti-annotated-uav.webm"
              className="btn btn-primary"
            >
              <Download size={16} aria-hidden="true" />
              Download Annotated UAV Video (.webm)
            </a>
          </div>
        )}
      </div>
    </section>
  );
}
