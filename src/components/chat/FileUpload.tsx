'use client';

import { useCallback, useRef, useState } from 'react';

const ACCEPTED_TYPES = ['.csv'];
const ACCEPTED_MIME = ['text/csv', 'text/plain'];
const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5 MB

export interface SelectedFile {
  file: File;
  name: string;
  size: string;
}

interface FileUploadProps {
  onFileSelect: (file: File | null) => void;
  selectedFile: SelectedFile | null;
  disabled?: boolean;
}

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function FileUpload({ onFileSelect, selectedFile, disabled }: FileUploadProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragOver, setDragOver] = useState(false);

  const [error, setError] = useState<string | null>(null);

  const handleFile = useCallback(
    (file: File | null) => {
      setError(null);
      if (!file) return;
      const ext = '.' + file.name.split('.').pop()?.toLowerCase();
      const validExt = ACCEPTED_TYPES.includes(ext);
      const validMime = ACCEPTED_MIME.includes(file.type) || file.type === '';
      if (!validExt && !validMime) {
        setError(`Unsupported file type "${ext}". Only CSV files are supported.`);
        return;
      }
      if (file.size > MAX_FILE_SIZE) {
        setError(`File is too large (${formatSize(file.size)}). Maximum size is ${formatSize(MAX_FILE_SIZE)}.`);
        return;
      }
      if (file.size === 0) {
        setError('File is empty.');
        return;
      }
      onFileSelect(file);
    },
    [onFileSelect],
  );

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setDragOver(false);
      const file = e.dataTransfer.files[0] ?? null;
      handleFile(file);
    },
    [handleFile],
  );

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(true);
  };

  const handleDragLeave = () => setDragOver(false);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    handleFile(e.target.files?.[0] ?? null);
    // Reset so same file can be re-selected
    e.target.value = '';
  };

  if (selectedFile) {
    return (
      <div className="flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm dark:border-blue-800 dark:bg-blue-950">
        <svg className="h-4 w-4 shrink-0 text-blue-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
        </svg>
        <span className="min-w-0 flex-1 truncate text-blue-800 dark:text-blue-200">
          {selectedFile.name}
        </span>
        <span className="shrink-0 text-blue-500">{selectedFile.size}</span>
        <button
          type="button"
          onClick={() => onFileSelect(null)}
          disabled={disabled}
          className="shrink-0 text-blue-400 hover:text-blue-600 disabled:opacity-40"
          aria-label="Remove file"
        >
          <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
      </div>
    );
  }

  return (
    <div
      onDrop={handleDrop}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      className={`rounded-lg border-2 border-dashed px-4 py-3 text-center text-sm transition-colors ${
        dragOver
          ? 'border-blue-400 bg-blue-50 dark:border-blue-500 dark:bg-blue-950'
          : 'border-zinc-300 dark:border-zinc-600'
      }`}
    >
      <input
        ref={inputRef}
        type="file"
        accept={ACCEPTED_TYPES.join(',')}
        onChange={handleInputChange}
        className="sr-only"
        disabled={disabled}
      />
      <p className="text-zinc-600 dark:text-zinc-400">
        Drag & drop a file here, or{' '}
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={disabled}
          className="font-medium text-blue-600 hover:underline disabled:opacity-40 dark:text-blue-400"
        >
          browse
        </button>
      </p>
      <p className="mt-1 text-xs text-zinc-400 dark:text-zinc-500">
        CSV files up to {formatSize(MAX_FILE_SIZE)}
      </p>
      {error && (
        <p className="mt-2 text-xs font-medium text-red-600 dark:text-red-400">{error}</p>
      )}
    </div>
  );
}

export { formatSize };
