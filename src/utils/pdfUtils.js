// src/utils/pdfUtils.js
// Shared helpers for moving PDF bytes between the generator, Supabase, and the browser.
// Kept dependency-free on purpose: pdf-lib produces the bytes, the browser renders them.

const BASE64_CHUNK_SIZE = 0x8000; // 32 KB — safely below the JS argument limit.

/**
 * Convert PDF bytes to base64 without spreading a large typed array into
 * String.fromCharCode (which throws "Maximum call stack size exceeded").
 */
export function bytesToBase64(bytes) {
  const array = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let binary = '';
  for (let offset = 0; offset < array.length; offset += BASE64_CHUNK_SIZE) {
    const chunk = array.subarray(offset, offset + BASE64_CHUNK_SIZE);
    binary += String.fromCharCode.apply(null, chunk);
  }
  return btoa(binary);
}

export function base64ToBytes(base64) {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function base64ToPdfBlob(base64) {
  return new Blob([base64ToBytes(base64)], { type: 'application/pdf' });
}

/** Create an object URL for a stored base64 PDF. Caller owns revocation. */
export function base64ToPdfObjectUrl(base64) {
  if (!base64) return null;
  return URL.createObjectURL(base64ToPdfBlob(base64));
}

/** Download a stored base64 PDF, preserving its original bytes. */
export function downloadBase64Pdf(base64, filename) {
  if (!base64) return false;
  const url = base64ToPdfObjectUrl(base64);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename || `SitRep_${Date.now()}.pdf`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  // Give the browser time to start the download before releasing the URL.
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  return true;
}
