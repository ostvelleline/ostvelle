// Identifies an upload by its bytes and rebuilds it without metadata.
// Returns null for anything that is not a well-formed JPEG, PNG or WebP.

function cleanJpeg(b) {
  const out = [b.subarray(0, 2)];
  let i = 2;
  while (i + 4 <= b.length) {
    if (b[i] !== 0xff) return null;
    const marker = b[i + 1];
    if (marker === 0xff) { i++; continue; }
    if (marker === 0xd9) {
      out.push(b.subarray(i, i + 2));
      return Buffer.concat(out);
    }
    const end = i + 2 + b.readUInt16BE(i + 2);
    if (end > b.length) return null;
    // APP0 is JFIF and APP14 carries the Adobe colour transform; both affect decoding.
    const metadata = (marker >= 0xe1 && marker <= 0xef && marker !== 0xee) || marker === 0xfe;
    if (!metadata) out.push(b.subarray(i, end));
    i = end;
    if (marker === 0xda) {
      let j = i;
      while (j + 1 < b.length && !(b[j] === 0xff && b[j + 1] !== 0x00 && !(b[j + 1] >= 0xd0 && b[j + 1] <= 0xd7))) j++;
      out.push(b.subarray(i, j));
      i = j;
      if (b[i + 1] === 0xd9) {
        out.push(b.subarray(i, i + 2));
        return Buffer.concat(out);
      }
    }
  }
  return null;
}

function cleanPng(b) {
  const keep = new Set(["IHDR", "PLTE", "IDAT", "IEND", "tRNS", "gAMA", "cHRM", "sRGB", "sBIT", "bKGD"]);
  const out = [b.subarray(0, 8)];
  let i = 8;
  while (i + 12 <= b.length) {
    const end = i + 12 + b.readUInt32BE(i);
    if (end > b.length) return null;
    const type = b.toString("latin1", i + 4, i + 8);
    if (keep.has(type)) out.push(b.subarray(i, end));
    if (type === "IEND") return Buffer.concat(out);
    i = end;
  }
  return null;
}

function cleanWebp(b) {
  const out = [];
  const limit = Math.min(b.length, 8 + b.readUInt32LE(4));
  let i = 12;
  while (i + 8 <= limit) {
    const size = b.readUInt32LE(i + 4);
    const end = i + 8 + size + (size % 2);
    if (end > b.length) return null;
    const type = b.toString("latin1", i, i + 4);
    if (type !== "EXIF" && type !== "XMP ") {
      const chunk = Buffer.from(b.subarray(i, end));
      if (type === "VP8X") chunk[8] &= ~0x0c;
      out.push(chunk);
    }
    i = end;
  }
  if (!out.length) return null;
  const body = Buffer.concat(out);
  const head = Buffer.from("RIFF\0\0\0\0WEBP", "latin1");
  head.writeUInt32LE(body.length + 4, 4);
  return Buffer.concat([head, body]);
}

export function cleanImage(b) {
  let type;
  let data;
  if (b.length < 16) return null;
  if (b[0] === 0xff && b[1] === 0xd8) {
    [type, data] = ["image/jpeg", cleanJpeg(b)];
  } else if (b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    [type, data] = ["image/png", cleanPng(b)];
  } else if (b.toString("latin1", 0, 4) === "RIFF" && b.toString("latin1", 8, 12) === "WEBP") {
    [type, data] = ["image/webp", cleanWebp(b)];
  }
  return data ? { type, data } : null;
}
