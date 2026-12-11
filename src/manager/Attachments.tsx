import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { uploadAttachment } from '../shared/api';
import { ATTACHMENT_MIMES, MAX_ATTACHMENT_BYTES, type AttachmentRef } from '../shared/types';
import type { ManagerTheme } from './ui';

const readDataUrl = (file: File): Promise<string> =>
  new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error ?? new Error('could not read the file'));
    r.readAsDataURL(file);
  });

export interface AttachmentDraft {
  items: AttachmentRef[];
  uploading: number;
  error: string | null;
  add: (files: Iterable<File>) => void;
  remove: (id: string) => void;
  clear: () => void;
}

/** Images picked, pasted or dropped into a composer, uploaded as they arrive. */
export function useAttachmentDraft(): AttachmentDraft {
  const [items, setItems] = useState<AttachmentRef[]>([]);
  const [uploading, setUploading] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const add = (files: Iterable<File>): void => {
    for (const file of files) {
      if (!(ATTACHMENT_MIMES as readonly string[]).includes(file.type)) {
        setError(`${file.name || 'That file'} is not a PNG, JPEG, WebP or GIF image`);
        continue;
      }
      if (file.size > MAX_ATTACHMENT_BYTES) {
        setError(`${file.name || 'That image'} is over ${MAX_ATTACHMENT_BYTES / 1024 / 1024} MB`);
        continue;
      }
      setError(null);
      setUploading((n) => n + 1);
      void readDataUrl(file)
        .then((dataUrl) => uploadAttachment(file.name || 'screenshot.png', dataUrl))
        .then((info) => setItems((xs) => [...xs, info]))
        .catch((e) => setError(`Upload failed: ${e instanceof Error ? e.message : String(e)}`))
        .finally(() => setUploading((n) => n - 1));
    }
  };
  return {
    items,
    uploading,
    error,
    add,
    remove: (id) => setItems((xs) => xs.filter((x) => x.id !== id)),
    clear: () => {
      setItems([]);
      setError(null);
    },
  };
}

/** Image files from a paste or drop, if any. */
export function imageFiles(data: DataTransfer | null): File[] {
  return data ? [...data.files].filter((f) => f.type.startsWith('image/')) : [];
}

/** Thumbnails, plus a placeholder per upload in flight; a click opens the image full size. */
export function AttachmentStrip(props: { items: AttachmentRef[]; pending?: number; theme: ManagerTheme; onRemove?: (id: string) => void }): React.ReactElement | null {
  const { theme } = props;
  const [open, setOpen] = useState<AttachmentRef | null>(null);
  const pending = props.pending ?? 0;
  if (!props.items.length && !pending) return null;
  return (
    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', margin: '4px 0' }} onClick={(e) => e.stopPropagation()}>
      {props.items.map((a) => (
        <span key={a.id} style={{ position: 'relative' }}>
          <button
            type="button"
            title="Open full size"
            aria-label="Open screenshot full size"
            onClick={() => setOpen(a)}
            style={{ padding: 0, border: `1px solid ${theme.appBorderColor}`, borderRadius: 4, background: 'transparent', cursor: 'zoom-in', display: 'block' }}
          >
            <img src={a.url} alt="" style={{ display: 'block', width: 72, height: 48, objectFit: 'cover', borderRadius: 3 }} />
          </button>
          {props.onRemove && (
            <button
              type="button"
              aria-label="Remove screenshot"
              onClick={() => props.onRemove?.(a.id)}
              style={{ position: 'absolute', top: -6, right: -6, width: 16, height: 16, borderRadius: 8, border: 'none', padding: 0, lineHeight: '16px', fontSize: 11, cursor: 'pointer', background: theme.color.darkest, color: theme.color.lightest }}
            >
              ×
            </button>
          )}
        </span>
      ))}
      {Array.from({ length: pending }, (_, i) => (
        <span
          key={`pending-${i}`}
          role="status"
          style={{ width: 72, height: 48, boxSizing: 'border-box', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', border: `1px dashed ${theme.appBorderColor}`, borderRadius: 4, fontSize: 10, color: theme.textMutedColor }}
        >
          Uploading…
        </span>
      ))}
      {open && <Lightbox item={open} onClose={() => setOpen(null)} />}
    </div>
  );
}

function Lightbox(props: { item: AttachmentRef; onClose: () => void }): React.ReactElement {
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') props.onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [props.onClose]);
  return createPortal(
    <div
      role="dialog"
      aria-label="Screenshot"
      data-communicado-overlay=""
      onClick={props.onClose}
      style={{ position: 'fixed', inset: 0, zIndex: 2000, background: 'rgba(0,0,0,0.75)', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'zoom-out' }}
    >
      <img src={props.item.url} alt="Screenshot" style={{ maxWidth: '92vw', maxHeight: '92vh', borderRadius: 4, boxShadow: '0 8px 32px rgba(0,0,0,0.5)' }} />
    </div>,
    document.body,
  );
}
