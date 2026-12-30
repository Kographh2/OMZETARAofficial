function fields(text: string) {
  const result = new Map<string, string>();
  let i = 0;
  while (i < text.length) {
    const h = text.slice(i, i + 4);
    if (!/^\d{4}$/.test(h)) throw Error();
    const tag = h.slice(0, 2),
      size = Number(h.slice(2));
    if (!size || result.has(tag) || i + 4 + size > text.length) throw Error();
    result.set(tag, text.slice(i + 4, i + 4 + size));
    i += size + 4;
  }
  return result;
}
export function readStatic(payload: string) {
  if (!/^[ -~]{40,2048}$/.test(payload) || !/6304[0-9A-F]{4}$/i.test(payload))
    throw Error();
  let crc = 65535;
  for (const c of payload.slice(0, -4)) {
    crc ^= c.charCodeAt(0) << 8;
    for (let k = 0; k < 8; k++)
      crc = ((crc << 1) ^ (crc & 32768 ? 0x1021 : 0)) & 65535;
  }
  const m = fields(payload);
  if (
    parseInt(m.get("63") || "", 16) !== crc ||
    m.get("00") !== "01" ||
    m.get("01") !== "11" ||
    m.get("53") !== "360" ||
    m.get("58") !== "ID" ||
    m.has("54") ||
    !m.get("59")?.trim() ||
    !m.get("60") ||
    fields(m.get("51") || "").get("00") !== "ID.CO.QRIS.WWW"
  )
    throw Error();
  return m.get("59")!.trim();
}
