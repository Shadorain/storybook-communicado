/** Screenshot attachments: decode and verify uploads, and resolve the ids comments reference. */

import { randomBytes } from 'node:crypto';
import { HttpError } from './http';
import type { StoredAttachment, Store } from './store';
import { API_BASE } from '../shared/events';
import { ATTACHMENT_MIMES, MAX_ATTACHMENT_BYTES, type AttachmentMime, type AttachmentRef } from '../shared/types';

/** Base64 of the size cap plus the data-URL prefix and JSON envelope. */
export const MAX_ATTACHMENT_REQUEST_BYTES = Math.ceil((MAX_ATTACHMENT_BYTES * 4) / 3) + 4096;
const MAX_PER_COMMENT = 10;
export const ATTACHMENT_CSP = "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox";

/** The declared type must match the file's magic bytes, so a renamed HTML file is never served as an image. */
function sniff(data: Buffer): { mime: AttachmentMime; width?: number; height?: number } | null {
  if (data.length >= 24 && data.readUInt32BE(0) === 0x89504e47 && data.toString('latin1', 12, 16) === 'IHDR') {
    return { mime: 'image/png', width: data.readUInt32BE(16), height: data.readUInt32BE(20) };
  }
  if (data.length >= 10 && /^GIF8[79]a$/.test(data.toString('latin1', 0, 6))) {
    return { mime: 'image/gif', width: data.readUInt16LE(6), height: data.readUInt16LE(8) };
  }
  if (data.length >= 30 && data.toString('latin1', 0, 4) === 'RIFF' && data.toString('latin1', 8, 12) === 'WEBP') {
    const chunk = data.toString('latin1', 12, 16);
    if (chunk === 'VP8X') return { mime: 'image/webp', width: 1 + data.readUIntLE(24, 3), height: 1 + data.readUIntLE(27, 3) };
    if (chunk === 'VP8L') {
      const b = data.readUInt32LE(21);
      return { mime: 'image/webp', width: (b & 0x3fff) + 1, height: ((b >> 14) & 0x3fff) + 1 };
    }
    if (chunk === 'VP8 ') return { mime: 'image/webp', width: data.readUInt16LE(26) & 0x3fff, height: data.readUInt16LE(28) & 0x3fff };
    return { mime: 'image/webp' };
  }
  if (data.length >= 4 && data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff) {
    // Walk segments to the first start-of-frame marker for the dimensions.
    let i = 2;
    while (i + 9 < data.length && data[i] === 0xff) {
      const marker = data[i + 1];
      const len = data.readUInt16BE(i + 2);
      if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
        return { mime: 'image/jpeg', height: data.readUInt16BE(i + 5), width: data.readUInt16BE(i + 7) };
      }
      i += 2 + len;
    }
    return { mime: 'image/jpeg' };
  }
  return null;
}

export function decodeAttachment(body: Record<string, unknown>): StoredAttachment {
  const dataUrl = typeof body.dataUrl === 'string' ? body.dataUrl : '';
  const m = /^data:([\w/+.-]+);base64,([A-Za-z0-9+/=\s]+)$/.exec(dataUrl);
  if (!m) throw new HttpError(400, 'dataUrl must be a base64 data: URL');
  const declared = m[1].toLowerCase();
  if (!(ATTACHMENT_MIMES as readonly string[]).includes(declared)) throw new HttpError(415, `attachments must be ${ATTACHMENT_MIMES.join(', ')}`);
  const data = Buffer.from(m[2], 'base64');
  if (!data.length) throw new HttpError(400, 'attachment is empty');
  if (data.length > MAX_ATTACHMENT_BYTES) throw new HttpError(413, `attachment too large (max ${MAX_ATTACHMENT_BYTES} bytes)`);
  const found = sniff(data);
  if (!found || found.mime !== declared) throw new HttpError(415, `attachment content is not a valid ${declared}`);
  const dims = found.width && found.height ? { width: found.width, height: found.height } : {};
  return { id: `att_${randomBytes(12).toString('base64url')}`, mime: found.mime, bytes: data.length, ...dims, data };
}

export function attachmentRef(a: Omit<StoredAttachment, 'data' | 'bytes'>): AttachmentRef {
  return {
    id: a.id,
    url: `${API_BASE}/attachments/${encodeURIComponent(a.id)}`,
    mime: a.mime,
    ...(a.width != null ? { width: a.width, height: a.height } : {}),
  };
}

/** Comment input attachments: ids from POST /attachments (full refs are accepted for their id). */
export function resolveAttachments(store: Store, raw: unknown): AttachmentRef[] | undefined {
  if (raw === undefined || raw === null) return undefined;
  if (!Array.isArray(raw)) throw new HttpError(400, 'attachments must be an array of attachment ids');
  if (raw.length > MAX_PER_COMMENT) throw new HttpError(400, `at most ${MAX_PER_COMMENT} attachments per comment`);
  const refs = raw.map((v) => {
    const id = typeof v === 'string' ? v : v && typeof v === 'object' && 'id' in v && typeof v.id === 'string' ? v.id : '';
    const a = id ? store.getAttachment(id) : null;
    if (!a) throw new HttpError(400, `unknown attachment ${JSON.stringify(id || v)} — upload it with POST ${API_BASE}/attachments first`);
    return attachmentRef(a);
  });
  return refs.length ? refs : undefined;
}
