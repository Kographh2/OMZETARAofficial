export function LocationGuide() {
  return (
    <details className="mt-3 rounded border border-line bg-white px-3 py-2 text-2xs leading-5 text-muted">
      <summary className="cursor-pointer font-medium text-ink">Cara mengizinkan lokasi</summary>
      <ul className="mt-2 list-disc space-y-1 pl-4">
        <li>
          <span className="font-medium text-ink">Chrome Android:</span> tap ikon gembok/settings di
          address bar → Site settings → Location → Allow. Atau Settings → Apps → Chrome → Permissions
          → Location → Allow.
        </li>
        <li>
          <span className="font-medium text-ink">Safari iPhone/iPad:</span> Settings → Safari →
          Location → Ask/Allow. Untuk per situs, tap ikon lock di address bar → Settings for this
          site → Location → Allow.
        </li>
        <li>
          <span className="font-medium text-ink">Chrome Desktop:</span> tap ikon gembok/settings →
          Site settings → Location → Allow. Pastikan lokasi sistem juga aktif di Settings →
          Privacy &amp; security → Location.
        </li>
        <li>
          <span className="font-medium text-ink">Edge Desktop:</span> tap ikon gembok/settings →
          Permissions for this site → Location → Allow. Pastikan lokasi sistem aktif di Settings →
          Privacy → Location.
        </li>
      </ul>
      <p className="mt-2">
        Browser dan izin lokasi sistem perlu diaktifkan. HTTPS juga wajib untuk deployment.
        Perangkat tanpa GPS tetap bisa memakai lokasi jaringan/Wi-Fi, tetapi akurasinya bisa lebih rendah.
      </p>
    </details>
  );
}