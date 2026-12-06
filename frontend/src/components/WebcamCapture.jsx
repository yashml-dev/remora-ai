import { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, CameraOff, Upload } from 'lucide-react';

export default function WebcamCapture({
  onCapture,
  onAutoFrame,
  onCameraStateChange,
  autoRecognize = false,
  intervalMs = 2500,
  actionLabel = 'Capture Frame',
  disabled = false,
  bbox = null,
  bboxVerified = false,
  variant = 'default',
  children,
}) {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  const inFlightRef = useRef(false);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [overlayBox, setOverlayBox] = useState(null);

  const captureBlob = useCallback(() => {
    return new Promise((resolve) => {
      const video = videoRef.current;
      const canvas = canvasRef.current;
      if (!video || !canvas || !video.videoWidth || !video.videoHeight) {
        resolve(null);
        return;
      }
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const ctx = canvas.getContext('2d');
      // Send original unflipped frame to backend
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      canvas.toBlob((blob) => resolve(blob), 'image/jpeg', 0.9);
    });
  }, []);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    inFlightRef.current = false;
    setCameraActive(false);
    setOverlayBox(null);
    if (onCameraStateChange) onCameraStateChange(false);
  }, [onCameraStateChange]);

  const startCamera = async () => {
    setCameraError('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'user' },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
      setCameraActive(true);
      if (onCameraStateChange) onCameraStateChange(true);
    } catch {
      setCameraError('Camera unavailable or permission denied. You can upload an image instead.');
      setCameraActive(false);
      if (onCameraStateChange) onCameraStateChange(false);
    }
  };

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  // Automatic recognition polling loop with strict in-flight guard
  useEffect(() => {
    if (!autoRecognize || !cameraActive || !onAutoFrame) return undefined;

    let cancelled = false;

    const runTick = async () => {
      if (cancelled || inFlightRef.current) return;
      const blob = await captureBlob();
      if (!blob || cancelled) return;

      inFlightRef.current = true;
      try {
        await onAutoFrame(blob);
      } finally {
        inFlightRef.current = false;
      }
    };

    const initialTimer = setTimeout(runTick, 700);
    const intervalId = setInterval(runTick, intervalMs);

    return () => {
      cancelled = true;
      clearTimeout(initialTimer);
      clearInterval(intervalId);
    };
  }, [autoRecognize, cameraActive, intervalMs, onAutoFrame, captureBlob]);

  // Compute mirrored bounding box aligned to object-cover video preview
  useEffect(() => {
    if (!bbox || !cameraActive || !videoRef.current) {
      setOverlayBox(null);
      return;
    }
    const video = videoRef.current;
    const vidW = video.videoWidth;
    const vidH = video.videoHeight;
    const dispW = video.clientWidth;
    const dispH = video.clientHeight;
    if (!vidW || !vidH || !dispW || !dispH) {
      setOverlayBox(null);
      return;
    }

    const [x, y, w, h] = bbox;
    const scale = Math.max(dispW / vidW, dispH / vidH);
    const offsetX = (vidW * scale - dispW) / 2;
    const offsetY = (vidH * scale - dispH) / 2;
    const mirroredX = vidW - (x + w);

    setOverlayBox({
      left: mirroredX * scale - offsetX,
      top: y * scale - offsetY,
      width: w * scale,
      height: h * scale,
    });
  }, [bbox, cameraActive]);

  const handleManualCapture = async () => {
    const blob = await captureBlob();
    if (blob && onCapture) {
      onCapture(blob, 'webcam');
    }
  };

  const handleFileUpload = (e) => {
    const file = e.target.files?.[0];
    if (file && onCapture) {
      onCapture(file, 'upload');
    }
    e.target.value = '';
  };

  const isHero = variant === 'hero';

  return (
    <div className="space-y-3">
      <div
        className={`relative overflow-hidden rounded-3xl border ${
          isHero
            ? 'bg-[#060B18] border-slate-800/90 min-h-[480px] lg:min-h-[580px] shadow-2xl bg-tech-grid'
            : 'bg-slate-900/5 border-slate-200/80 aspect-[4/3]'
        } flex items-center justify-center`}
      >
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          style={{ transform: 'scaleX(-1)' }}
          className={`w-full h-full object-cover ${isHero ? 'absolute inset-0' : ''} ${
            cameraActive ? 'block' : 'hidden'
          }`}
        />

        {/* Mirrored Face Bounding Box Overlay */}
        {cameraActive && overlayBox && (
          <div
            className={`pointer-events-none absolute rounded-2xl border-2 transition-all duration-300 ${
              bboxVerified
                ? 'border-cyan-400 shadow-[0_0_24px_rgba(34,211,238,0.28)]'
                : 'border-amber-400/80 shadow-[0_0_16px_rgba(251,191,36,0.2)]'
            }`}
            style={{
              left: `${overlayBox.left}px`,
              top: `${overlayBox.top}px`,
              width: `${overlayBox.width}px`,
              height: `${overlayBox.height}px`,
            }}
          />
        )}

        {!cameraActive && (
          <div className="relative z-10 text-center px-6 py-10 max-w-md">
            <div
              className={`mx-auto mb-4 w-14 h-14 rounded-2xl flex items-center justify-center border ${
                isHero
                  ? 'bg-blue-500/10 border-cyan-400/25 text-cyan-300'
                  : 'bg-cyan-50 border-cyan-100 text-cyan-600'
              }`}
            >
              <Camera className="w-7 h-7" />
            </div>
            <p className={`text-base font-semibold ${isHero ? 'text-white' : 'text-slate-700'}`}>
              {isHero ? 'Camera-First Recognition Workspace' : 'Webcam Preview'}
            </p>
            <p className={`text-xs mt-1.5 leading-relaxed ${isHero ? 'text-slate-400' : 'text-slate-500'}`}>
              {isHero
                ? 'Start the camera to automatically verify consenting profiles and surface approved context, or upload a photo below.'
                : 'Start camera for live capture or upload a photo below.'}
            </p>
          </div>
        )}

        {/* Slot for floating overlays (status badge + floating contextual flashcard) */}
        {children}

        <canvas ref={canvasRef} className="hidden" />
      </div>

      {cameraError && (
        <p className="text-xs text-amber-300 bg-amber-950/60 border border-amber-500/30 rounded-xl px-3.5 py-2.5">
          {cameraError}
        </p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          {!cameraActive ? (
            <button
              type="button"
              onClick={startCamera}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium transition cursor-pointer ${
                isHero
                  ? 'bg-gradient-to-r from-blue-600 to-cyan-500 text-white hover:brightness-110 shadow-lg shadow-blue-600/25'
                  : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Camera className="w-4 h-4" />
              Start Camera
            </button>
          ) : (
            <>
              {!autoRecognize && (
                <button
                  type="button"
                  onClick={handleManualCapture}
                  disabled={disabled}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium bg-[#0B192C] text-white hover:bg-[#1E3A5F] disabled:opacity-50 transition cursor-pointer"
                >
                  <Camera className="w-4 h-4 text-cyan-300" />
                  {actionLabel}
                </button>
              )}
              <button
                type="button"
                onClick={stopCamera}
                className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium transition cursor-pointer ${
                  isHero
                    ? 'bg-slate-900/90 border border-slate-700 text-slate-200 hover:bg-slate-800'
                    : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                <CameraOff className="w-4 h-4 text-rose-400" />
                Stop Camera
              </button>
            </>
          )}

          <label
            className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium transition cursor-pointer ${
              isHero
                ? 'bg-slate-900/80 border border-slate-700/80 text-slate-200 hover:border-cyan-400/40'
                : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            <Upload className="w-4 h-4 text-cyan-400" />
            Upload Photo
            <input
              type="file"
              accept="image/*"
              onChange={handleFileUpload}
              disabled={disabled}
              className="hidden"
            />
          </label>
        </div>
      </div>
    </div>
  );
}
