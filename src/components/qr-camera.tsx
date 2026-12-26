"use client";
import { useEffect, useRef, useState } from "react";
export function Camera({
  read,
  front = false,
}: {
  read: (s: string) => Promise<boolean>;
  front?: boolean;
}) {
  const ref = useRef<HTMLVideoElement>(null),
    callback = useRef(read);
  callback.current = read;
  const [selfie, flip] = useState(front),
    [attempt, retry] = useState(0),
    [message, say] = useState(""),
    [failed, fail] = useState(false);
  useEffect(() => {
    let stopped = false,
      stream: MediaStream | undefined,
      timer: ReturnType<typeof setTimeout>;
    const stop = () => stream?.getTracks().forEach((t) => t.stop());
    async function start() {
      try {
        say("Izinkan kamera untuk membaca QR.");
        fail(false);
        stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: {
            facingMode: selfie ? "user" : "environment",
            width: { ideal: 960 },
          },
        });
        if (stopped) {
          stop();
          return;
        }
        const video = ref.current!;
        video.srcObject = stream;
        await video.play();
        const { default: decode } = await import("jsqr");
        const canvas = document.createElement("canvas"),
          ctx = canvas.getContext("2d", { willReadFrequently: true })!;
        if (stopped) return;
        say("Posisikan QR di tengah kamera.");
        async function frame() {
          if (stopped) return;
          if (video.readyState >= 2 && video.videoWidth) {
            const size = Math.min(video.videoHeight, video.videoWidth);
            canvas.width = canvas.height = Math.min(size, 600);
            ctx.drawImage(
              video,
              (video.videoWidth - size) / 2,
              (video.videoHeight - size) / 2,
              size,
              size,
              0,
              0,
              canvas.width,
              canvas.height,
            );
            const qr = decode(
              ctx.getImageData(0, 0, canvas.width, canvas.height).data,
              canvas.width,
              canvas.height,
            );
            if (qr) {
              try {
                if (await callback.current(qr.data)) {
                  stop();
                  say("QR diterima.");
                  return;
                }
                say("QR tidak sesuai. Periksa kembali.");
              } catch {
                say("Gagal mengirim. Coba lagi.");
              }
              if (!stopped) timer = setTimeout(frame, 1800);
              return;
            }
          }
          timer = setTimeout(frame, 170);
        }
        void frame();
      } catch {
        stop();
        if (!stopped) {
          fail(true);
          say("Kamera tidak tersedia. Periksa izin kamera dan koneksi HTTPS.");
        }
      }
    }
    void start();
    return () => {
      stopped = true;
      clearTimeout(timer);
      stop();
    };
  }, [selfie, attempt]);
  return (
    <div className="space-y-2 text-center">
      <video
        style={{
          width: "min(100%,48vh)",
          aspectRatio: 1,
          objectFit: "cover",
          margin: "auto",
          borderRadius: 16,
        }}
        playsInline
        muted
        ref={ref}
      />
      <p role="status">{message}</p>
      <button
        className="underline"
        type="button"
        onClick={() => (failed ? retry(attempt + 1) : flip(!selfie))}
      >
        {failed ? "Coba lagi" : "Ganti kamera"}
      </button>
    </div>
  );
}
