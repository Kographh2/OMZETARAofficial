import QRCode from "qrcode";
// Inline public/brand/omzetara-mark.svg so the logo survives saving the QR image.
const badge = `<svg viewBox="0 0 100 100" width="100%" height="100%"><rect x="44" y="44" width="12" height="12" fill="white"/><svg xmlns="http://www.w3.org/2000/svg" x="45" y="45" width="10" height="10" viewBox="0 0 128 128" role="img" aria-label="OMZETARA">
  <title>OMZETARA</title>
  <defs>
    <linearGradient id="omz-mark-blue" x1="14" y1="120" x2="114" y2="8" gradientUnits="userSpaceOnUse">
      <stop offset="0" stop-color="#0B3FCB"/>
      <stop offset="0.5" stop-color="#1668FF"/>
      <stop offset="1" stop-color="#5BC4FF"/>
    </linearGradient>
    <clipPath id="omz-mark-circle">
      <circle cx="64" cy="64" r="62"/>
    </clipPath>
    <mask id="omz-mark-slash" maskUnits="userSpaceOnUse" x="0" y="0" width="128" height="128">
      <rect width="128" height="128" fill="#fff"/>
      <path d="M-6 128C46 122 26 92 64 64S82 6 134 0" fill="none" stroke="#000" stroke-width="19"/>
    </mask>
  </defs>
  <g clip-path="url(#omz-mark-circle)" mask="url(#omz-mark-slash)">
    <rect width="128" height="128" fill="url(#omz-mark-blue)"/>
  </g>
</svg></svg>`;
export async function brandedQr(content: string) {
  try {
    const svg = await QRCode.toString(content, {
      type: "svg",
      width: 720,
      margin: 4,
      errorCorrectionLevel: "H",
    });
    return (
      "data:image/svg+xml;charset=utf-8," +
      encodeURIComponent(svg.replace("</svg>", badge + "</svg>"))
    );
  } catch {
    return QRCode.toDataURL(content, {
      width: 720,
      margin: 4,
      errorCorrectionLevel: "M",
    });
  }
}
