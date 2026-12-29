"use client";
import {chime} from "@/components/payment-sound";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import jsQR from "jsqr";
import {
  Camera,
  CameraOff,
  Flashlight,
  FlashlightOff,
  Keyboard,
  Loader2,
  RefreshCw,
  Smartphone,
  Wifi,
} from "lucide-react";
import { extractCashToken } from "@/lib/scanner-cash";
import { formatIDR } from "@/lib/utils";

type CameraState = "idle" | "starting" | "on" | "error";

interface ScannedOrder {
  id: string;
  orderNumber: string;
  status: string;
  totalIdr: number;
  paid: boolean;
  paymentMethod: string | null;
  paymentStatus: string | null;
  canSettleCash: boolean;
  statusUrl: string;
}

interface CashPreview {
  id: string;
  orderNumber: string;
  status: string;
  totalIdr: number;
  paid: boolean;
  paymentMethod: string | null;
  paymentStatus: string | null;
  expiresAt?: string;
}

type ScanResult =
  | { status: "idle" }
  | { status: "sending"; payload: string }
  | { status: "success"; payload: string; eventId: string; at: string; duplicate?: boolean }
  | { status: "order"; payload: string; order: ScannedOrder; at: string }
  | { status: "cash"; payload: string; token: string; preview: CashPreview; at: string }
  | { status: "paid"; payload: string; order: ScannedOrder; at: string; message: string }
  | { status: "cash-paid"; payload: string; preview: CashPreview; at: string; message: string }
  | { status: "error"; payload: string; message: string };

interface TorchCapabilities extends MediaTrackCapabilities {
  torch?: boolean;
}

interface WakeLockSentinelLike {
  release: () => Promise<void>;
  addEventListener: (type: "release", listener: () => void) => void;
}
interface WakeLockNavigator {
  wakeLock?: { request: (type: "screen") => Promise<WakeLockSentinelLike> };
}

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

function beep(ok: boolean) {
  try {
    const AudioCtor =
      window.AudioContext ??
      (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtor) return;
    const context = new AudioCtor();
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = "sine";
    oscillator.frequency.value = ok ? 880 : 220;
    gain.gain.value = 0.04;
    oscillator.connect(gain);
    gain.connect(context.destination);
    oscillator.start();
    oscillator.stop(context.currentTime + 0.12);
    window.setTimeout(() => context.close().catch(() => undefined), 400);
  } catch {
    // Audio is an enhancement only.
  }
}

function vibrate(pattern: number | number[]) {
  try {
    navigator.vibrate?.(pattern);
  } catch {
    // Vibration is not supported everywhere.
  }
}

function paymentMethodLabel(method: string | null): string {
  if (method === "cash") return "Tunai";
  if (method === "qris") return "QRIS";
  if (method === "unpaid") return "Belum dibayar";
  return "Tanpa pembayaran";
}

function paymentStatusLabel(status: string | null, method: string | null): string {
  if (status === "paid") return "Lunas";
  if (status === "awaiting_customer" && method === "cash") return "Menunggu konfirmasi tunai";
  if (status === "awaiting_customer" && method === "va") return "Menunggu pembayaran VA";
  if (status === "awaiting_customer") return "Menunggu pembayaran QRIS";
  if (status === "awaiting_payment") return "Menunggu pembayaran";
  if (status === "failed") return "Pembayaran gagal";
  if (status === "expired") return "Pembayaran kedaluwarsa";
  if (status === "cancelled") return "Pembayaran dibatalkan";
  if (status === "processing") return "Diproses";
  return status ?? "Belum ada pembayaran";
}

export function ScannerClient({
  deviceName,
  branchName,
  deviceType,
  mode = "order",
}: {
  deviceName: string;
  branchName: string | null;
  deviceType: string;
  mode?: "order" | "cash";
}) {
  const isCashMode = mode === "cash";
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const sendingRef = useRef(false);
  const lastScanRef = useRef<{ payload: string; at: number } | null>(null);
  const payloadHandlerRef = useRef<(payload: string) => void>(() => undefined);
  const wakeLockRef = useRef<WakeLockSentinelLike | null>(null);
  const hidBufferRef = useRef("");
  const hidTimerRef = useRef<number | null>(null);

  const [cameraState, setCameraState] = useState<CameraState>("idle");
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [facing, setFacing] = useState<"environment" | "user">("environment");
  const [cameras, setCameras] = useState<MediaDeviceInfo[]>([]);
  const [selectedCamera, setSelectedCamera] = useState("");
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [result, setResult] = useState<ScanResult>({ status: "idle" });
  const [manualCode, setManualCode] = useState("");
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [confirmingOrder, setConfirmingOrder] = useState<ScannedOrder | null>(null);
  const [settling, setSettling] = useState(false);
  const [settleError, setSettleError] = useState<string | null>(null);
  const [cashToken, setCashToken] = useState<string | null>(null);
  const [cashSettling, setCashSettling] = useState(false);
  const [cashError, setCashError] = useState<string | null>(null);

  const submitPayload = useCallback(async (rawPayload: string) => {
    const payload = rawPayload.trim();
    if (!payload || sendingRef.current) return;
    const now = Date.now();
    if (
      lastScanRef.current &&
      lastScanRef.current.payload === payload &&
      now - lastScanRef.current.at < 2_500
    ) {
      return;
    }
    lastScanRef.current = { payload, at: now };
    sendingRef.current = true;
    setResult({ status: "sending", payload });
    if (isCashMode) {
      const token = extractCashToken(payload);
      if (!token) {
        setResult({ status: "error", payload, message: "QR ini bukan QR konfirmasi pembayaran tunai." });
        beep(false);
        vibrate([80, 60, 80]);
        return;
      }
      try {
        setCashToken(token);
        const response = await fetch("/api/scanner/cash/confirm", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ token, action: "preview" }),
          cache: "no-store",
        });
        const data = (await response.json().catch(() => ({}))) as {
          ok?: boolean;
          error?: string;
          expiresAt?: string;
          order?: CashPreview;
        };
        if (!response.ok || !data.ok || !data.order) {
          setResult({ status: "error", payload, message: data.error ?? "QR ini bukan QR konfirmasi pembayaran tunai." });
          beep(false);
          vibrate([80, 60, 80]);
          return;
        }
        setResult({
          status: "cash",
          payload,
          token,
          preview: data.order,
          at: new Date().toISOString(),
        });
        beep(true);
        vibrate(60);
        return;
      } catch {
        setResult({ status: "error", payload, message: "Koneksi gagal. Periksa jaringan." });
        beep(false);
        vibrate([80, 60, 80]);
        return;
      } finally {
        sendingRef.current = false;
      }
    }
    try {
      const response = await fetch("/api/scanner/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ payload }),
        cache: "no-store",
      });
      const data = (await response.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        eventId?: string;
        receivedAt?: string;
        duplicate?: boolean;
        kind?: "order";
        order?: ScannedOrder;
      };
      if (!response.ok || !data.ok) {
        setResult({ status: "error", payload, message: data.error ?? "Kode gagal dikirim." });
        beep(false);
        vibrate([80, 60, 80]);
        return;
      }
      if (data.kind === "order" && data.order) {
        setResult({
          status: "order",
          payload,
          order: data.order,
          at: data.receivedAt ?? new Date().toISOString(),
        });
        beep(true);
        vibrate(60);
        return;
      }
      setResult({
        status: "success",
        payload,
        eventId: data.eventId ?? "",
        at: data.receivedAt ?? new Date().toISOString(),
        duplicate: data.duplicate,
      });
      beep(true);
      vibrate(60);
    } catch {
      setResult({ status: "error", payload, message: "Koneksi gagal. Periksa jaringan." });
      beep(false);
      vibrate([80, 60, 80]);
    } finally {
      sendingRef.current = false;
    }
  }, [isCashMode]);

  useEffect(() => {
    payloadHandlerRef.current = (payload: string) => {
      void submitPayload(payload);
    };
  }, [submitPayload]);

  const stopCamera = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) track.stop();
      streamRef.current = null;
    }
    if (videoRef.current) videoRef.current.srcObject = null;
    if (wakeLockRef.current) {
      wakeLockRef.current.release().catch(() => undefined);
      wakeLockRef.current = null;
    }
    setTorchOn(false);
    setTorchSupported(false);
    setCameraState("idle");
  }, []);

  const requestWakeLock = useCallback(async () => {
    const nav = navigator as unknown as WakeLockNavigator;
    if (!nav.wakeLock || wakeLockRef.current || document.visibilityState !== "visible") return;
    try {
      const sentinel = await nav.wakeLock.request("screen");
      wakeLockRef.current = sentinel;
      sentinel.addEventListener("release", () => {
        wakeLockRef.current = null;
      });
    } catch {
      // Wake lock is optional and may be rejected.
    }
  }, []);

  const scanFrame = useCallback(() => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas || video.readyState < video.HAVE_CURRENT_DATA) {
      rafRef.current = requestAnimationFrame(scanFrame);
      return;
    }
    const width = video.videoWidth;
    const height = video.videoHeight;
    if (!width || !height) {
      rafRef.current = requestAnimationFrame(scanFrame);
      return;
    }
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (!context) {
      rafRef.current = requestAnimationFrame(scanFrame);
      return;
    }
    context.drawImage(video, 0, 0, width, height);
    const image = context.getImageData(0, 0, width, height);
    const code = jsQR(image.data, image.width, image.height, { inversionAttempts: "dontInvert" });
    if (code?.data) payloadHandlerRef.current(code.data);
    rafRef.current = requestAnimationFrame(scanFrame);
  }, []);

  const startCamera = useCallback(
    async (cameraId?: string, nextFacing: "environment" | "user" = facing) => {
      if (!window.isSecureContext) {
        setCameraState("error");
        setCameraError("Kamera memerlukan HTTPS. Buka tautan scanner melalui alamat HTTPS.");
        return;
      }
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraState("error");
        setCameraError("Browser ini tidak mendukung akses kamera. Gunakan input manual atau scanner HID.");
        return;
      }
      stopCamera();
      setCameraState("starting");
      setCameraError(null);
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: cameraId
            ? { deviceId: { exact: cameraId }, width: { ideal: 1280 }, height: { ideal: 720 } }
            : { facingMode: { ideal: nextFacing }, width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false,
        });
        streamRef.current = stream;
        const video = videoRef.current;
        if (!video) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        video.srcObject = stream;
        await video.play().catch(() => undefined);
        setCameraState("on");
        const devices = await navigator.mediaDevices.enumerateDevices();
        setCameras(devices.filter((device) => device.kind === "videoinput"));
        const track = stream.getVideoTracks()[0];
        const capabilities = track.getCapabilities?.() as TorchCapabilities | undefined;
        setTorchSupported(Boolean(capabilities?.torch));
        void requestWakeLock();
        rafRef.current = requestAnimationFrame(scanFrame);
      } catch (error) {
        const name = error instanceof DOMException ? error.name : "";
        setCameraState("error");
        setCameraError(
          name === "NotAllowedError"
            ? "Izin kamera ditolak. Izinkan kamera pada pengaturan browser lalu coba lagi."
            : name === "NotFoundError"
              ? "Kamera tidak ditemukan pada perangkat ini."
              : "Kamera gagal dibuka. Tutup aplikasi lain yang memakai kamera lalu coba lagi.",
        );
      }
    },
    [facing, requestWakeLock, scanFrame, stopCamera],
  );

  useEffect(() => {
    return () => stopCamera();
  }, [stopCamera]);

  useEffect(() => {
    function onVisibility() {
      if (document.visibilityState === "visible" && cameraState === "on") {
        void requestWakeLock();
      }
    }
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [cameraState, requestWakeLock]);

  useEffect(() => {
    function onBeforeInstall(event: Event) {
      event.preventDefault();
      setInstallPrompt(event as BeforeInstallPromptEvent);
    }
    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    return () => window.removeEventListener("beforeinstallprompt", onBeforeInstall);
  }, []);

  useEffect(() => {
    if (!("serviceWorker" in navigator) || !window.isSecureContext) return;
    navigator.serviceWorker.register("/scanner-sw.js", { scope: "/scanner" }).catch(() => undefined);
  }, []);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.key === "Enter") {
        const buffered = hidBufferRef.current.trim();
        hidBufferRef.current = "";
        if (hidTimerRef.current) window.clearTimeout(hidTimerRef.current);
        if (buffered.length >= 2) {
          event.preventDefault();
          void submitPayload(buffered);
        }
        return;
      }
      if (event.key.length !== 1) return;
      hidBufferRef.current += event.key;
      if (hidBufferRef.current.length > 2000) hidBufferRef.current = hidBufferRef.current.slice(-2000);
      if (hidTimerRef.current) window.clearTimeout(hidTimerRef.current);
      hidTimerRef.current = window.setTimeout(() => {
        hidBufferRef.current = "";
      }, 350);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      if (hidTimerRef.current) window.clearTimeout(hidTimerRef.current);
    };
  }, [submitPayload]);

  async function toggleTorch() {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track?.getCapabilities) return;
    const next = !torchOn;
    try {
      await track.applyConstraints({
        advanced: [{ torch: next }],
      } as unknown as MediaTrackConstraints);
      setTorchOn(next);
    } catch {
      setTorchSupported(false);
    }
  }

  function switchCamera() {
    const next = facing === "environment" ? "user" : "environment";
    setFacing(next);
    setSelectedCamera("");
    void startCamera(undefined, next);
  }

  function onSelectCamera(cameraId: string) {
    setSelectedCamera(cameraId);
    void startCamera(cameraId || undefined, facing);
  }

  function submitManual(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!manualCode.trim()) return;
    void submitPayload(manualCode);
    setManualCode("");
  }

  async function settleCash() {
    if (!confirmingOrder || settling) return;
    setSettling(true);
    setSettleError(null);
    try {
      const response = await fetch("/api/scanner/order/settle", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderId: confirmingOrder.id }),
        cache: "no-store",
      });
      const data = (await response.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        message?: string;
      };
      if (!response.ok || !data.ok) {
        setSettleError(data.error ?? "Pembayaran tunai gagal dikonfirmasi.");
        beep(false);
        vibrate([80, 60, 80]);
        return;
      }
      const paidOrder: ScannedOrder = {
        ...confirmingOrder,
        paid: true,
        paymentStatus: "paid",
        canSettleCash: false,
      };
      setResult({
        status: "paid",
        payload: confirmingOrder.orderNumber,
        order: paidOrder,
        at: new Date().toISOString(),
        message: data.message ?? "Pembayaran tunai dicatat.",
      });
      setConfirmingOrder(null);
      void chime();
      vibrate([60, 40, 60]);
    } catch {
      setSettleError("Koneksi gagal. Periksa jaringan lalu coba lagi.");
      beep(false);
    } finally {
      setSettling(false);
    }
  }

  async function confirmCash() {
    if (!cashToken || cashSettling) return;
    setCashSettling(true);
    setCashError(null);
    try {
      const response = await fetch("/api/scanner/cash/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: cashToken, action: "confirm" }),
        cache: "no-store",
      });
      const data = (await response.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        message?: string;
        order?: CashPreview;
      };
      if (!response.ok || !data.ok || !data.order) {
        setCashError(data.error ?? "Pembayaran tunai gagal dikonfirmasi.");
        beep(false);
        vibrate([80, 60, 80]);
        return;
      }
      const preview = data.order;
      setResult({
        status: "cash-paid",
        payload: cashToken,
        preview,
        at: new Date().toISOString(),
        message: data.message ?? "Pembayaran tunai dikonfirmasi.",
      });
      setCashToken(null);
      stopCamera();
      void chime();
      vibrate([60, 40, 60]);
    } catch {
      setCashError("Koneksi gagal. Periksa jaringan lalu coba lagi.");
      beep(false);
    } finally {
      setCashSettling(false);
    }
  }

  async function installApp() {
    if (!installPrompt) return;
    await installPrompt.prompt();
    const choice = await installPrompt.userChoice;
    if (choice.outcome === "accepted") setInstallPrompt(null);
  }

  return (
    <div className="space-y-4">
      {isCashMode ? (
        <div className="rounded-xl border border-emerald-300/25 bg-emerald-400/10 p-4">
          <h1 className="text-base font-semibold text-white">Scanner Konfirmasi Tunai</h1>
          <p className="mt-1 text-xs leading-5 text-emerald-100/80">
            Scan QR pesanan pelanggan untuk mengonfirmasi pembayaran tunai. QRIS, transfer, dan pembayaran lain tidak akan diproses.
          </p>
        </div>
      ) : null}
      <div className="rounded-xl border border-white/15 bg-white/5 p-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-sm font-semibold">{deviceName}</p>
            <p className="text-2xs text-white/50">{branchName ?? "Semua cabang"} · {deviceType === "hid_scanner" ? "HID scanner" : "Kamera ponsel"}</p>
          </div>
          <span className="inline-flex items-center gap-1 rounded-full border border-emerald-300/30 bg-emerald-400/10 px-2 py-0.5 text-2xs text-emerald-200">
            <Wifi className="h-3 w-3" /> Sesi aktif
          </span>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-white/15 bg-black">
        <div className="relative aspect-[3/4] w-full sm:aspect-video">
          <video ref={videoRef} playsInline muted className="h-full w-full object-cover" />
          <canvas ref={canvasRef} className="hidden" />
          {cameraState !== "on" ? (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-full border border-white/20 bg-white/10">
                <Camera className="h-6 w-6" />
              </div>
              <p className="text-sm text-white/70">
                {cameraState === "starting" ? "Membuka kamera…" : "Kamera belum aktif"}
              </p>
              {cameraError ? <p className="max-w-xs text-xs leading-5 text-red-200">{cameraError}</p> : null}
              <button
                type="button"
                onClick={() => void startCamera(selectedCamera || undefined, facing)}
                disabled={cameraState === "starting"}
                className="inline-flex items-center gap-2 rounded-md bg-accent px-4 py-2 text-sm font-semibold text-white hover:bg-accent-dark disabled:opacity-60"
              >
                {cameraState === "starting" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Camera className="h-4 w-4" />}
                {cameraState === "error" ? "Coba lagi" : "Mulai kamera"}
              </button>
            </div>
          ) : null}
          {cameraState === "on" ? (
            <div className="pointer-events-none absolute inset-0">
              <div className="absolute inset-[15%] rounded-lg border-2 border-white/60 shadow-[0_0_0_9999px_rgba(0,0,0,0.28)]" />
            </div>
          ) : null}
          {cameraState === "on" ? (
            <div className="absolute inset-x-0 bottom-0 flex items-center justify-between gap-2 bg-gradient-to-t from-black/70 to-transparent p-3">
              <select
                aria-label="Pilih kamera"
                value={selectedCamera}
                onChange={(event) => onSelectCamera(event.target.value)}
                className="max-w-[55%] rounded border border-white/20 bg-black/50 px-2 py-1.5 text-xs text-white"
              >
                <option value="">Kamera utama</option>
                {cameras.map((camera, index) => (
                  <option key={camera.deviceId || index} value={camera.deviceId}>
                    {camera.label || `Kamera ${index + 1}`}
                  </option>
                ))}
              </select>
              <div className="flex gap-2">
                {torchSupported ? (
                  <button type="button" onClick={() => void toggleTorch()} aria-label="Senter" className="rounded border border-white/20 bg-black/50 p-2 text-white">
                    {torchOn ? <FlashlightOff className="h-4 w-4" /> : <Flashlight className="h-4 w-4" />}
                  </button>
                ) : null}
                <button type="button" onClick={switchCamera} aria-label="Ganti kamera" className="rounded border border-white/20 bg-black/50 p-2 text-white">
                  <RefreshCw className="h-4 w-4" />
                </button>
                <button type="button" onClick={stopCamera} aria-label="Matikan kamera" className="rounded border border-white/20 bg-black/50 p-2 text-white">
                  <CameraOff className="h-4 w-4" />
                </button>
              </div>
            </div>
          ) : null}
        </div>
      </div>

      <div className="rounded-xl border border-white/15 bg-white/5 p-4">
        <div className="flex items-center gap-2 text-sm font-semibold"><Keyboard className="h-4 w-4" /> Input manual / HID</div>
        <p className="mt-1 text-2xs leading-5 text-white/50">
          Scanner HID USB/Bluetooth dapat langsung mengetik kode lalu Enter. Kamera tidak wajib.
        </p>
        <form onSubmit={submitManual} className="mt-3 flex gap-2">
          <input
            value={manualCode}
            onChange={(event) => setManualCode(event.target.value)}
            maxLength={2000}
            placeholder={isCashMode ? "Tempel URL QR konfirmasi tunai…" : "Tempel atau ketik kode…"}
            aria-label={isCashMode ? "Kode konfirmasi tunai" : "Kode pesanan"}
            className="min-w-0 flex-1 rounded-md border border-white/20 bg-black/30 px-3 py-2 text-sm text-white placeholder:text-white/35 focus:border-accent focus:outline-none"
          />
          <button type="submit" disabled={result.status === "sending"} className="rounded-md bg-white px-3 py-2 text-sm font-semibold text-ink hover:bg-white/90 disabled:opacity-60">
            Kirim
          </button>
        </form>
      </div>

      {result.status !== "idle" ? (
        <div
          className={`rounded-xl border p-4 text-sm ${
            result.status === "success" ||
            result.status === "paid" ||
            result.status === "cash-paid"
              ? "border-emerald-300/30 bg-emerald-400/10"
              : result.status === "error"
                ? "border-red-300/30 bg-red-400/10"
                : "border-white/15 bg-white/5"
          }`}
          aria-live="polite"
        >
          {result.status === "sending" ? (
            <p className="flex items-center gap-2 text-white/70"><Loader2 className="h-4 w-4 animate-spin" /> Mengirim kode…</p>
          ) : result.status === "cash" ? (
            <div>
              <p className="font-semibold text-white">Pembayaran tunai · {result.preview.orderNumber}</p>
              <dl className="mt-2 space-y-1 text-xs text-white/65">
                <div className="flex justify-between gap-3"><dt>Total yang harus diterima</dt><dd className="font-semibold tabular-nums text-white">{formatIDR(result.preview.totalIdr)}</dd></div>
                <div className="flex justify-between gap-3"><dt>Pembayaran</dt><dd>Tunai</dd></div>
                <div className="flex justify-between gap-3"><dt>Status</dt><dd>Menunggu konfirmasi</dd></div>
                <div className="flex justify-between gap-3"><dt>Pesanan</dt><dd>{result.preview.status}</dd></div>
              </dl>
              <div className="mt-3 rounded-lg border border-amber-300/30 bg-amber-400/10 p-3">
                <p className="text-xs leading-5 text-amber-100">
                  Pastikan uang tunai diterima sebelum menekan tombol. Kode QR saja bukan bukti pembayaran berhasil.
                </p>
                <button
                  type="button"
                  onClick={() => void confirmCash()}
                  disabled={cashSettling}
                  className="mt-2 w-full rounded-md bg-white px-3 py-2 text-sm font-semibold text-ink hover:bg-white/90 disabled:opacity-60"
                >
                  {cashSettling ? <span className="inline-flex items-center gap-2"><Loader2 className="h-4 w-4 animate-spin" /> Memproses…</span> : "Konfirmasi Pembayaran Tunai"}
                </button>
              </div>
              {cashError ? <p className="mt-2 text-xs text-red-100">{cashError}</p> : null}
            </div>
          ) : result.status === "cash-paid" ? (
            <div>
              <p className="font-semibold text-white">Pembayaran tunai lunas · {result.preview.orderNumber}</p>
              <p className="mt-1 text-xs text-emerald-100">{result.message}</p>
              <p className="mt-1 text-xs text-white/65">Total diterima: {formatIDR(result.preview.totalIdr)}. Kamera dihentikan.</p>
            </div>
          ) : result.status === "order" ? (
            <div>
              <p className="font-semibold text-white">Pesanan {result.order.orderNumber}</p>
              <dl className="mt-2 space-y-1 text-xs text-white/65">
                <div className="flex justify-between gap-3"><dt>Total</dt><dd className="font-semibold tabular-nums text-white">{formatIDR(result.order.totalIdr)}</dd></div>
                <div className="flex justify-between gap-3"><dt>Pembayaran</dt><dd>{paymentMethodLabel(result.order.paymentMethod)}</dd></div>
                <div className="flex justify-between gap-3"><dt>Status</dt><dd>{result.order.paid ? "Lunas" : paymentStatusLabel(result.order.paymentStatus, result.order.paymentMethod)}</dd></div>
                <div className="flex justify-between gap-3"><dt>Pesanan</dt><dd>{result.order.status}</dd></div>
              </dl>
              {result.order.canSettleCash ? (
                <div className="mt-3 rounded-lg border border-amber-300/30 bg-amber-400/10 p-3">
                  <p className="text-xs leading-5 text-amber-100">
                    Pastikan uang tunai sudah diterima sebelum menandai pesanan lunas. Scan QR saja tidak berarti pembayaran berhasil.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setSettleError(null);
                      setConfirmingOrder(result.order);
                    }}
                    className="mt-2 w-full rounded-md bg-white px-3 py-2 text-sm font-semibold text-ink hover:bg-white/90"
                  >
                    Konfirmasi uang tunai diterima
                  </button>
                </div>
              ) : result.order.paid ? (
                <p className="mt-2 text-xs text-emerald-100">Pesanan sudah lunas. Tidak ada tindakan pembayaran.</p>
              ) : (
                <p className="mt-2 text-2xs leading-5 text-white/50">
                  Konfirmasi tunai hanya tersedia untuk pesanan tunai yang menunggu kasir. QRIS hanya lunas lewat webhook terverifikasi.
                </p>
              )}
              <a href={result.order.statusUrl} className="mt-2 inline-block text-2xs text-white/65 underline hover:text-white">
                Buka status pesanan
              </a>
            </div>
          ) : result.status === "paid" ? (
            <>
              <p className="font-semibold text-emerald-100">Pembayaran tunai dicatat</p>
              <p className="mt-1 text-xs text-white/65">{result.order.orderNumber} · {formatIDR(result.order.totalIdr)}</p>
              <p className="mt-2 text-2xs text-emerald-100/70">{result.message}</p>
            </>
          ) : result.status === "success" ? (
            <>
              <p className="font-semibold text-emerald-100">{result.duplicate ? "Kode sudah diterima" : "Kode berhasil dikirim"}</p>
              <p className="mt-1 break-all font-mono text-xs text-white/70">{result.payload}</p>
              <p className="mt-2 text-2xs text-white/50">
                Masuk antrean scan toko pada {new Date(result.at).toLocaleTimeString("id-ID")}. Pemindaian kode produk tidak mengubah status pembayaran.
              </p>
            </>
          ) : (
            <>
              <p className="font-semibold text-red-100">Kode gagal diproses</p>
              <p className="mt-1 break-all font-mono text-xs text-white/60">{result.payload}</p>
              <p className="mt-2 text-2xs text-red-200/80">{result.message}</p>
            </>
          )}
        </div>
      ) : null}

      {confirmingOrder ? (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-4 sm:items-center">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="cash-confirm-title"
            className="w-full max-w-sm rounded-xl border border-white/15 bg-[#171717] p-5 text-white shadow-xl"
          >
            <h2 id="cash-confirm-title" className="text-base font-semibold">Konfirmasi pembayaran tunai?</h2>
            <p className="mt-1 text-sm text-white/60">Pesanan {confirmingOrder.orderNumber}</p>
            <p className="mt-3 text-2xl font-semibold tabular-nums">{formatIDR(confirmingOrder.totalIdr)}</p>
            <div className="mt-3 rounded-lg border border-amber-300/25 bg-amber-400/10 p-3 text-xs leading-5 text-amber-100">
              Hanya lanjutkan setelah uang tunai benar-benar diterima. Tindakan ini menandai pesanan lunas dan tercatat di audit log.
            </div>
            {settleError ? (
              <p className="mt-3 rounded-md border border-red-300/30 bg-red-400/10 p-2 text-xs text-red-100" role="alert">
                {settleError}
              </p>
            ) : null}
            <div className="mt-4 grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={settling}
                onClick={() => {
                  setConfirmingOrder(null);
                  setSettleError(null);
                }}
                className="rounded-md border border-white/20 px-3 py-2 text-sm font-medium text-white/80 hover:bg-white/10 disabled:opacity-50"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={settling}
                onClick={() => void settleCash()}
                className="flex items-center justify-center gap-1.5 rounded-md bg-emerald-400 px-3 py-2 text-sm font-semibold text-black hover:bg-emerald-300 disabled:opacity-60"
              >
                {settling ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                {settling ? "Menyimpan…" : "Ya, sudah diterima"}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3 text-2xs leading-5 text-white/45">
        <p className="flex items-center gap-1.5 text-white/65"><Smartphone className="h-3.5 w-3.5" /> Layar tetap menyala?</p>
        <p>OMZETARA meminta Screen Wake Lock bila browser mendukung. Browser dapat melepasnya saat tab disembunyikan. Tidak ada jaminan layar menyala tanpa batas.</p>
        {installPrompt ? (
          <button type="button" onClick={() => void installApp()} className="mt-2 rounded border border-white/20 px-2 py-1 text-white/80 hover:bg-white/10">
            Tambahkan ke layar utama
          </button>
        ) : (
          <p className="mt-2">Pasang lewat menu browser “Tambahkan ke layar utama”. Dukungan pemasangan berbeda tiap browser.</p>
        )}
      </div>
    </div>
  );
}
