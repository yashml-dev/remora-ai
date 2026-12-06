import { useCallback, useEffect, useRef, useState } from 'react';
import { FigmaIcon } from './FigmaIcon';

export default function WebcamCapture({
  onCapture,
  onAutoFrame,
  onCameraStateChange,
  autoRecognize = false,
  intervalMs = 2500,
  actionLabel = 'Capture sample',
  disabled = false,
  bbox = null,
  markerLabel = '',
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
  const [resolution, setResolution] = useState('LIVE');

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
    if (onCameraStateChange) onCameraStateChange(false, null);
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
      if (onCameraStateChange) onCameraStateChange(true, null);
    } catch (err) {
      const isDenied = err?.name === 'NotAllowedError' || err?.name === 'PermissionDeniedError';
      const msg = isDenied
        ? 'Allow camera access in your browser settings, then try again.'
        : 'Camera unavailable. You can upload a photo instead.';
      setCameraError(msg);
      setCameraActive(false);
      if (onCameraStateChange) onCameraStateChange(false, isDenied ? 'denied' : 'error');
    }
  };

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  // Automatic recognition loop with strict in-flight guard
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

  // Compute horizontally mirrored bounding box aligned to object-cover video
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

  if (variant === 'figma') {
    return (
      <section className="camera-viewport">
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          onLoadedMetadata={(e) => {
            const v = e.currentTarget;
            if (v.videoHeight) setResolution(`${v.videoHeight}P`);
          }}
          className={`camera-image ${cameraActive ? 'block' : 'hidden'}`}
        />
        <div className="camera-shade" />

        {cameraActive && overlayBox && (
          <div
            className="face-marker"
            style={{
              left: `${overlayBox.left}px`,
              top: `${overlayBox.top}px`,
              width: `${overlayBox.width}px`,
              height: `${overlayBox.height}px`,
            }}
          >
            <i />
            {markerLabel && <span>{markerLabel}</span>}
          </div>
        )}

        {children({ cameraActive, cameraError, resolution, startCamera, stopCamera, handleFileUpload })}

        {cameraActive && (
          <div className="camera-controls">
            <label className="control-button" title="Upload photo fallback" aria-label="Upload photo">
              <FigmaIcon name="upload" size={16} />
              <input
                type="file"
                accept="image/*"
                onChange={handleFileUpload}
                disabled={disabled}
                className="hidden"
              />
            </label>
            <button type="button" className="end-camera" onClick={stopCamera}>
              <FigmaIcon name="stop" size={14} />
              Stop camera
            </button>
          </div>
        )}

        <div className="frame-corners">
          <i />
          <i />
          <i />
          <i />
        </div>
        <canvas ref={canvasRef} className="hidden" />
      </section>
    );
  }

  // Default compact capture widget for Enrollment Modal
  return (
    <div style={{ width: '100%' }}>
      <div
        className="capture-face"
        style={{ width: '100%', height: '210px', position: 'relative', overflow: 'hidden', marginBottom: '12px' }}
      >
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          style={{
            transform: 'scaleX(-1)',
            width: '100%',
            height: '100%',
            objectFit: 'cover',
            display: cameraActive ? 'block' : 'none',
          }}
        />
        {!cameraActive && (
          <>
            <FigmaIcon name="camera" size={27} />
            <span>Camera preview</span>
          </>
        )}
        <canvas ref={canvasRef} className="hidden" />
      </div>

      {cameraError && (
        <p style={{ color: '#f4bd77', fontSize: '10px', marginBottom: '10px' }}>{cameraError}</p>
      )}

      <div style={{ display: 'flex', gap: '8px', justifyContent: 'center', flexWrap: 'wrap' }}>
        {!cameraActive ? (
          <button type="button" className="secondary-button" onClick={startCamera}>
            <FigmaIcon name="camera" size={14} />
            Start camera
          </button>
        ) : (
          <>
            <button
              type="button"
              className="primary-button"
              onClick={handleManualCapture}
              disabled={disabled}
            >
              <FigmaIcon name="camera" size={14} />
              {actionLabel}
            </button>
            <button type="button" className="secondary-button" onClick={stopCamera}>
              Stop
            </button>
          </>
        )}

        <label className="secondary-button" style={{ cursor: 'pointer' }}>
          <FigmaIcon name="upload" size={14} />
          Upload photo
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
  );
}
