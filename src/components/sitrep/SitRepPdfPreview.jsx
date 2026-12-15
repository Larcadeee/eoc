// src/components/sitrep/SitRepPdfPreview.jsx
import React, { useState } from 'react';

export default function SitRepPdfPreview({
  pdfUrl,
  onError,
  onLoad,
  className = ''
}) {
  const [error, setError] = useState(null);

  const handleDownload = () => {
    if (!pdfUrl) return;
    const link = document.createElement('a');
    link.href = pdfUrl;
    link.download = `SitRep_${Date.now()}.pdf`;
    link.click();
  };

  const handleOpenInNewTab = () => {
    if (!pdfUrl) return;
    window.open(pdfUrl, '_blank');
  };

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
              onClick={handleOpenInNewTab}
              className="px-4 py-2 text-sm font-semibold text-white bg-blue-600 rounded hover:bg-blue-700"
            >
              Open in New Tab
            </button>
            <button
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
            onClick={handleOpenInNewTab}
            className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded hover:bg-slate-100"
            title="Open in New Tab"
          >
            Open in New Tab
          </button>
          <button
            onClick={handleDownload}
            className="px-3 py-1.5 text-xs font-semibold text-white bg-blue-600 rounded hover:bg-blue-700"
            title="Download PDF"
          >
            Download
          </button>
        </div>
      </div>
      
      {/* PDF Viewer - iframe with browser's native PDF viewer */}
      <div className="relative flex-1 w-full min-h-0">
        <iframe
          src={pdfUrl}
          title="SitRep PDF Preview"
          className="w-full h-full border-0"
          onError={(e) => {
            console.error('iframe load error:', e);
            setError('Failed to load PDF in preview. Try opening in new tab.');
          }}
          sandbox="allow-scripts allow-same-origin"
        />
      </div>
    </div>
  );
}