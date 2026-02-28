'use client';

import { useRef, useState, KeyboardEvent } from 'react';
import FileUpload, { SelectedFile, formatSize } from './FileUpload';

interface ChatInputProps {
  onSend: (message: string, file: File | null) => void;
  disabled?: boolean;
}

export default function ChatInput({ onSend, disabled }: ChatInputProps) {
  const [message, setMessage] = useState('');
  const [selectedFile, setSelectedFile] = useState<SelectedFile | null>(null);
  const [showUpload, setShowUpload] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const canSend = (message.trim() || selectedFile) && !disabled;

  const handleSend = () => {
    if (!canSend) return;
    onSend(message.trim(), selectedFile?.file ?? null);
    setMessage('');
    setSelectedFile(null);
    setShowUpload(false);
    textareaRef.current?.focus();
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleFileSelect = (file: File | null) => {
    if (!file) {
      setSelectedFile(null);
      return;
    }
    setSelectedFile({ file, name: file.name, size: formatSize(file.size) });
    setShowUpload(false);
  };

  return (
    <div className="border-t border-zinc-200 bg-white p-4 dark:border-zinc-700 dark:bg-zinc-900">
      {showUpload && (
        <div className="mb-3">
          <FileUpload
            onFileSelect={handleFileSelect}
            selectedFile={selectedFile}
            disabled={disabled}
          />
        </div>
      )}

      {selectedFile && !showUpload && (
        <div className="mb-3">
          <FileUpload
            onFileSelect={handleFileSelect}
            selectedFile={selectedFile}
            disabled={disabled}
          />
        </div>
      )}

      <div className="flex items-end gap-2">
        <button
          type="button"
          onClick={() => setShowUpload((v) => !v)}
          disabled={disabled}
          aria-label="Attach file"
          className={`shrink-0 rounded-lg p-2 transition-colors disabled:opacity-40 ${
            showUpload || selectedFile
              ? 'bg-blue-100 text-blue-600 dark:bg-blue-900 dark:text-blue-400'
              : 'text-zinc-500 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800'
          }`}
        >
          <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M15.172 7l-6.586 6.586a2 2 0 102.828 2.828l6.414-6.586a4 4 0 00-5.656-5.656l-6.415 6.585a6 6 0 108.486 8.486L20.5 13" />
          </svg>
        </button>

        <textarea
          ref={textareaRef}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          onKeyDown={handleKeyDown}
          disabled={disabled}
          placeholder={selectedFile ? 'Add a message (optional)...' : 'Type a message...'}
          rows={1}
          className="flex-1 resize-none rounded-xl border border-zinc-300 bg-zinc-50 px-4 py-2.5 text-sm text-zinc-900 placeholder-zinc-400 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 disabled:opacity-50 dark:border-zinc-600 dark:bg-zinc-800 dark:text-zinc-100 dark:placeholder-zinc-500"
          style={{ minHeight: '44px', maxHeight: '200px' }}
          onInput={(e) => {
            const el = e.currentTarget;
            el.style.height = 'auto';
            el.style.height = Math.min(el.scrollHeight, 200) + 'px';
          }}
        />

        <button
          type="button"
          onClick={handleSend}
          disabled={!canSend}
          aria-label="Send message"
          className="shrink-0 rounded-xl bg-blue-600 p-2.5 text-white transition-colors hover:bg-blue-700 disabled:opacity-40 disabled:cursor-not-allowed"
        >
          <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8" />
          </svg>
        </button>
      </div>

      <p className="mt-2 text-center text-xs text-zinc-400">
        Press Enter to send · Shift+Enter for new line
      </p>
    </div>
  );
}
