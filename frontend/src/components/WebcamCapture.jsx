import { useEffect, useRef, useState } from 'react';
import { Camera, CameraOff, Upload } from 'lucide-react';

export default function WebcamCapture({ onCapture, actionLabel = 'Capture Frame', disabled = false }) {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState('');

  const startCamera = async () => {
    setCameraError('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: 'user' },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
      setCameraActive(true);
    } catch {
      setCameraError('Camera unavailable or permission denied. You can upload an image instead.');
      setCameraActive(false);
    }
  };

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    return () => stopCamera();
  }, []);

  const handleCapture = () => {
    if (!videoRef.current || !canvasRef.current) return;
    const video = videoRef.current;
    const canvas = canvasRef.current;
    canvas.width = video.videoWidth || 640;
    canvas.height = video.videoHeight || 480;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(
      (blob) => {
        if (blob && onCapture) {
          onCapture(blob, 'webcam');
        }
      },
      'image/jpeg',
      0.92
    );
  };

  const handleFileUpload = (e) => {
    const file = e.target.files?.[0];
    if (file && onCapture) {
      onCapture(file, 'upload');
    }
    e.target.value = '';
  };

  return (
    <div className="space-y-3">
      <div className="relative overflow-hidden rounded-2xl bg-slate-900/5 border border-slate-200/80 aspect-[4/3] flex items-center justify-center">
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className={`w-full h-full object-cover ${cameraActive ? 'block' : 'hidden'}`}
        />
        {!cameraActive && (
          <div className="text-center px-6 py-8">
            <div className="mx-auto mb-3 w-12 h-12 rounded-2xl bg-cyan-50 border border-cyan-100 flex items-center justify-center text-cyan-600">
              <Camera className="w-6 h-6" />
            </div>
            <p className="text-sm font-medium text-slate-700">Webcam Preview</p>
            <p className="text-xs text-slate-500 mt-1">
              Start camera for live recognition or upload a photo below.
            </p>
          </div>
        )}
        <canvas ref={canvasRef} className="hidden" />
      </div>

      {cameraError && (
        <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
          {cameraError}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-2">
        {!cameraActive ? (
          <button
            type="button"
            onClick={startCamera}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 transition cursor-pointer"
          >
            <Camera className="w-4 h-4 text-cyan-600" />
            Start Camera
          </button>
        ) : (
          <>
            <button
              type="button"
              onClick={handleCapture}
              disabled={disabled}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium bg-[#0B192C] text-white hover:bg-[#1E3A5F] disabled:opacity-50 transition cursor-pointer"
            >
              <Camera className="w-4 h-4 text-cyan-300" />
              {actionLabel}
            </button>
            <button
              type="button"
              onClick={stopCamera}
              className="inline-flex items-center gap-2 px-3 py-2 rounded-xl text-sm font-medium bg-white border border-slate-200 text-slate-600 hover:bg-slate-50 transition cursor-pointer"
            >
              <CameraOff className="w-4 h-4" />
              Stop
            </button>
          </>
        )}

        <label className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 transition cursor-pointer">
          <Upload className="w-4 h-4 text-emerald-600" />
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
  );
}
