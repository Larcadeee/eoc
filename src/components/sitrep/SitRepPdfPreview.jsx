// src/components/sitrep/SitRepPdfPreview.jsx
import React, { useCallback, useEffect, useRef, useState } from 'react';

// Chrome's built-in PDF viewer sometimes loads the document before firing
// `load` on the iframe. Waiting a beat avoids blank print previews.
const PRINT_LOAD_DELAY_MS = 700;
const PRINT_FALLBACK_MS = 2500;
const PRINT_FRAME_LIFETIME_MS = 60000;

export default function SitRepPdfPreview({
  pdfUrl,
  fileName,
  className = '',
  onError,
  onLoad
}) {
  // Tie the error to the URL it belongs to so switching documents clears it
  // without a setState-in-effect.
  const [errorState, setErrorState] = useState({ url: null, message: '' });
  const error = errorState.url === pdfUrl ? errorState.message : null;

  const printFrameRef = useRef(null);
  const printFallbackTimerRef = useRef(null);

  const reportError = useCallback((message) => {
    setErrorState({ url: pdfUrl, message });
    onError?.(new Error(message));
  }, [pdfUrl, onError]);

  useEffect(() => () => {
    if (printFallbackTimerRef.current) {
      window.clearTimeout(printFallbackTimerRef.current);
      printFallbackTimerRef.current = null;
    }
    if (printFrameRef.current?.parentNode) {
      printFrameRef.current.parentNode.removeChild(printFrameRef.current);
    }
    printFrameRef.current = null;
  }, []);

  const handleDownload = () => {
    if (!pdfUrl) return;
    const link = document.createElement('a');
    link.href = pdfUrl;
    link.download = fileName || `SitRep_${Date.now()}.pdf`;
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  const handleOpenInNewTab = () => {
    if (!pdfUrl) return;
    // Do not pass 'noopener' as a feature here: Chrome then returns null even
    // when the tab opened, which would look like a popup block.
    const opened = window.open(pdfUrl, '_blank');
    if (opened) {
      opened.opener = null;
    } else {
      reportError('Your browser blocked the new tab. Allow pop-ups for this site and try again.');
    }
  };

  const handlePrint = useCallback(() => {
    if (!pdfUrl) return;

    // Cancel any pending print from a previous click before starting over.
    if (printFallbackTimerRef.current) {
      window.clearTimeout(printFallbackTimerRef.current);
      printFallbackTimerRef.current = null;
    }

    // A dedicated, unsandboxed frame is the reliable way to hand a Blob PDF to
    // Chrome's native viewer and print every page.
    if (printFrameRef.current?.parentNode) {
      printFrameRef.current.parentNode.removeChild(printFrameRef.current);
    }

    const frame = document.createElement('iframe');
    frame.setAttribute('title', 'SitRep print frame');
    frame.style.position = 'fixed';
    frame.style.right = '0';
    frame.style.bottom = '0';
    frame.style.width = '1px';
    frame.style.height = '1px';
    frame.style.opacity = '0';
    frame.style.pointerEvents = 'none';
    frame.style.border = '0';
    frame.src = pdfUrl;

    let printed = false;
    const triggerPrint = () => {
      if (printed) return;
      printed = true;
      if (printFallbackTimerRef.current) {
        window.clearTimeout(printFallbackTimerRef.current);
        printFallbackTimerRef.current = null;
      }
      try {
        frame.contentWindow?.focus();
        frame.contentWindow?.print();
      } catch (err) {
        console.error('Print failed:', err);
        reportError('Printing was blocked by the browser. Use "Open in New Tab" and print from there.');
      }
    };

    frame.onload = () => {
      window.setTimeout(triggerPrint, PRINT_LOAD_DELAY_MS);
    };
    printFallbackTimerRef.current = window.setTimeout(triggerPrint, PRINT_FALLBACK_MS);

    printFrameRef.current = frame;
    document.body.appendChild(frame);

    // Keep the frame alive while the print dialog is open, then clean up.
    window.setTimeout(() => {
      if (frame.parentNode) frame.parentNode.removeChild(frame);
      if (printFrameRef.current === frame) printFrameRef.current = null;
    }, PRINT_FRAME_LIFETIME_MS);
  }, [pdfUrl, reportError]);

  if (!pdfUrl) {
    return (
      <div className={`flex items-center justify-center h-[700px] bg-white border border-slate-200 rounded-xl ${className}`}>
        <div className="text-center text-slate-500">
          <p className="text-sm font-medium">No PDF to preview</p>
          <p className="text-xs mt-1">Generate a PDF first</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className={`flex flex-col items-center justify-center h-[700px] bg-white border border-rose-200 rounded-xl ${className}`}>
        <div className="text-center text-rose-600 p-4">
          <p className="font-medium mb-2">Failed to load PDF</p>
          <p className="text-sm mb-4">{error}</p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={handleOpenInNewTab}
              className="px-4 py-2 text-sm font-semibold text-white bg-blue-600 rounded hover:bg-blue-700"
            >
              Open in New Tab
            </button>
            <button
              type="button"
              onClick={handleDownload}
              className="px-4 py-2 text-sm font-semibold text-blue-600 border border-blue-600 rounded hover:bg-blue-50"
            >
              Download PDF
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={`bg-white border border-slate-200 rounded-xl overflow-hidden ${className} flex flex-col`} style={{ minHeight: '700px' }}>
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 p-3 bg-slate-50 border-b border-slate-200 flex-shrink-0">
        <div className="flex items-center gap-2 text-xs text-slate-500">
          <span>PDF Preview — Uses browser's native PDF viewer</span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handlePrint}
            className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded hover:bg-slate-100"
            title="Print the entire PDF"
          >
            Print
          </button>
          <button
            type="button"
            onClick={handleOpenInNewTab}
            className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded hover:bg-slate-100"
            title="Open in New Tab"
          >
            Open in New Tab
          </button>
          <button
            type="button"
            onClick={handleDownload}
            className="px-3 py-1.5 text-xs font-semibold text-white bg-blue-600 rounded hover:bg-blue-700"
            title="Download the entire PDF"
          >
            Download
          </button>
        </div>
      </div>

      {/* PDF Viewer - full document, all pages, native scrolling and zoom.
          No sandbox: Chrome's PDF plugin must be free to render the Blob. */}
      <div className="relative flex-1 w-full min-h-0">
        <iframe
          src={pdfUrl}
          title="SitRep PDF Preview"
          className="w-full h-full border-0"
          style={{ minHeight: '640px' }}
          onLoad={() => onLoad?.()}
          onError={() => reportError('Failed to load PDF in preview. Try opening in new tab.')}
        />
      </div>
    </div>
  );
}
