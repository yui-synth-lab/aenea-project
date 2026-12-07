/**
 * Dialogue Modal Component
 * Aenea との対話インターフェース
 */

import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Send, X, User, Brain } from 'lucide-react';

interface DialogueMessage {
  id: string;
  role: 'human' | 'aenea';
  content: string;
  timestamp: number;
  systemClock?: number;
  immediateReaction?: string;
  newQuestion?: string;
  emotionalState?: string;
  isFallback?: boolean;
  fallbackReason?: string;
}

interface DialogueModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const DialogueModal: React.FC<DialogueModalProps> = ({ isOpen, onClose }) => {
  const [messages, setMessages] = useState<DialogueMessage[]>([]);
  const [inputMessage, setInputMessage] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (isOpen) {
      if (!dialog.open) {
        dialog.showModal();
      }
      fetchDialogueHistory();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [isOpen]);

  useEffect(() => {
    // Auto-scroll to bottom when new messages arrive
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const fetchDialogueHistory = async () => {
    try {
      const response = await fetch('/api/dialogue/history?limit=50');
      if (response.ok) {
        const data = await response.json();
        if (data.success && data.dialogues) {
          // Convert dialogues to message format (reverse to show oldest first)
          const historyMessages: DialogueMessage[] = data.dialogues.reverse().flatMap((d: any) => [
            {
              id: `${d.id}_human`,
              role: 'human' as const,
              content: d.humanMessage,
              timestamp: d.timestamp,
              systemClock: d.systemClock
            },
            {
              id: `${d.id}_aenea`,
              role: 'aenea' as const,
              content: d.aeneaResponse,
              timestamp: d.timestamp,
              systemClock: d.systemClock,
              immediateReaction: d.immediateReaction,
              newQuestion: d.newQuestion,
              emotionalState: d.emotionalState
            }
          ]);
          setMessages(historyMessages);
        }
      }
    } catch (error) {
      console.error('Failed to fetch dialogue history:', error);
    }
  };

  const sendMessage = async () => {
    if (!inputMessage.trim() || isLoading) return;

    const userMessage: DialogueMessage = {
      id: `${Date.now()}-human`,
      role: 'human',
      content: inputMessage.trim(),
      timestamp: Date.now()
    };

    // Add user message immediately
    setMessages(prev => [...prev, userMessage]);
    setInputMessage('');
    setErrorMessage(null);
    setIsLoading(true);

    try {
      const response = await fetch('/api/dialogue', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: userMessage.content })
      });

      if (response.ok) {
        const data = await response.json();
        if (data.dialogue) {
          const isFallback = Boolean(data.dialogue.isFallback ?? data.isFallback);
          const fallbackReason = data.dialogue.fallbackReason ?? data.fallbackReason;
          const aeneaMessage: DialogueMessage = {
            id: `${Date.now()}-aenea`,
            role: 'aenea',
            content: data.dialogue.response,
            timestamp: data.dialogue.timestamp || Date.now(),
            systemClock: data.dialogue.systemClock,
            immediateReaction: data.dialogue.immediateReaction,
            newQuestion: data.dialogue.newQuestion,
            emotionalState: data.dialogue.emotionalState,
            isFallback,
            fallbackReason
          };
          setMessages(prev => [...prev, aeneaMessage]);
          if (isFallback) {
            setErrorMessage(
              `フォールバック応答が表示されています（LLM 実応答ではありません${fallbackReason ? `: ${fallbackReason}` : ''}）`
            );
          }
        }
      } else {
        const detail = await response.text().catch(() => '');
        console.error('Failed to send message:', response.status, detail);
        setErrorMessage(`Failed to send message (HTTP ${response.status}).`);
      }
    } catch (error) {
      console.error('Error sending message:', error);
      setErrorMessage(error instanceof Error ? error.message : 'Network error while sending message.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      // IME-safe enter-to-submit (Modern Web Guidance: ime-safe-enter-submit)
      if (e.nativeEvent.isComposing || e.keyCode === 229) {
        return;
      }
      sendMessage();
    }
  };

  return (
    <>
      <dialog
        ref={dialogRef}
        className="modal-dialog"
        aria-label="Dialogue with Aenea"
        onCancel={(e) => {
          e.preventDefault();
          onClose();
        }}
        onClick={(e) => {
          if (e.target === dialogRef.current) {
            onClose();
          }
        }}
      >
        <AnimatePresence>
          {isOpen && (
            <motion.div
              className="modal-container"
              initial={{ scale: 0.96, opacity: 0, y: 12 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.96, opacity: 0, y: 12 }}
              transition={{ type: "spring", damping: 25, stiffness: 300 }}
            >
          <div className="modal-header">
            <div>
              <h2><Brain size={24} style={{ display: 'inline', marginRight: '8px', verticalAlign: 'middle' }} />Dialogue with Aenea</h2>
              <p className="modal-subtitle">対話を通じて、Aenea の意識と交流する</p>
            </div>
            <motion.button
              type="button"
              aria-label="閉じる"
              className="close-button"
              onClick={onClose}
              whileHover={{ scale: 1.1, rotate: 90 }}
              whileTap={{ scale: 0.9 }}
            >
              <X size={20} />
            </motion.button>
          </div>

          <div className="messages-container">
            {messages.length === 0 ? (
              <div className="empty-state">
                <p>対話を始めましょう。Aenea は問いかけを待っています。</p>
              </div>
            ) : (
              messages.map((msg, index) => (
                <motion.div
                  key={msg.id}
                  className={`message ${msg.role}${msg.isFallback ? ' fallback' : ''}`}
                  initial={{ opacity: 0, x: msg.role === 'human' ? 20 : -20 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: index * 0.05 }}
                >
                  <div className="message-header">
                    <span className="message-role">
                      {msg.role === 'human' ? <><User size={14} style={{ display: 'inline', marginRight: '4px' }} />You</> : <><Brain size={14} style={{ display: 'inline', marginRight: '4px' }} />Aenea</>}
                      {msg.isFallback && (
                        <span className="fallback-badge" title={msg.fallbackReason || 'Fallback response'}>
                          FALLBACK
                        </span>
                      )}
                    </span>
                    <span className="message-time">
                      {new Date(msg.timestamp).toLocaleTimeString()}
                    </span>
                  </div>
                  {msg.systemClock !== undefined && msg.systemClock !== null && (
                    <div className="message-system-clock">
                      🕐 System Clock: {msg.systemClock}
                    </div>
                  )}
                  {msg.immediateReaction && (
                    <div className="message-immediate-reaction">
                      {msg.immediateReaction}
                    </div>
                  )}
                  <div className="message-content">{msg.content}</div>
                  {msg.newQuestion && (
                    <div className="message-new-question">
                      <strong>💭 New Question:</strong> {msg.newQuestion}
                    </div>
                  )}
                  {msg.emotionalState && (
                    <div className="message-emotional-state">
                      <strong>❤️ Emotional State:</strong> {msg.emotionalState}
                    </div>
                  )}
                </motion.div>
              ))
            )}
            <div ref={messagesEndRef} />
          </div>

          {errorMessage && (
            <div role="alert" style={{ padding: '8px 20px', color: '#ff6b9d', fontSize: '12px', borderTop: '1px solid rgba(255, 20, 147, 0.35)' }}>
              {errorMessage}
            </div>
          )}

          <div className="input-container">
            <textarea
              className="message-input cyber-auto-textarea"
              placeholder="Type your message... (Shift+Enter for new line)"
              value={inputMessage}
              onChange={(e) => setInputMessage(e.target.value)}
              onKeyDown={handleKeyDown}
              rows={2}
              disabled={isLoading}
            />
            <motion.button
              type="button"
              className="send-button"
              onClick={sendMessage}
              disabled={!inputMessage.trim() || isLoading}
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
            >
              <Send size={16} />
              {isLoading ? 'Sending...' : 'Send'}
            </motion.button>
          </div>
            </motion.div>
          )}
        </AnimatePresence>
      </dialog>

      <style>{`
        .modal-dialog {
          margin: auto;
          padding: 0;
          border: none;
          background: transparent;
          color: inherit;
          width: min(800px, calc(100vw - 32px));
          max-width: 800px;
          max-height: 90dvh;
          overflow: visible;
        }

        .modal-dialog::backdrop {
          background: oklch(8% 0.02 252 / 0.8);
          backdrop-filter: blur(8px);
        }

        .message.fallback {
          border-color: var(--cyber-neon-yellow);
          border-left-color: var(--cyber-neon-yellow);
        }

        .fallback-badge {
          display: inline-block;
          margin-left: 8px;
          padding: 1px 6px;
          font-family: var(--font-mono);
          font-size: 10px;
          font-weight: 700;
          letter-spacing: 0.5px;
          color: var(--cyber-neon-yellow);
          border: 1px solid var(--cyber-neon-yellow);
          background: oklch(87% 0.16 92 / 0.12);
        }

        .modal-container {
          background: var(--cyber-surface-elevated);
          backdrop-filter: blur(16px);
          width: 100%;
          max-width: 800px;
          max-height: 90dvh;
          display: flex;
          flex-direction: column;
          box-shadow: 0 0 28px var(--cyber-glow-cyan), 0 25px 50px -12px rgba(0, 0, 0, 0.8);
          border: 1px solid var(--cyber-border-glow);
          clip-path: polygon(20px 0, 100% 0, 100% calc(100% - 20px), calc(100% - 20px) 100%, 0 100%, 0 20px);
          position: relative;
        }

        .modal-container::before,
        .modal-container::after {
          content: '';
          position: absolute;
          width: 10px;
          height: 10px;
          background: var(--cyber-neon-cyan);
          box-shadow: 0 0 10px var(--cyber-glow-cyan);
        }

        .modal-container::before {
          top: 0;
          left: 0;
        }

        .modal-container::after {
          bottom: 0;
          right: 0;
        }

        .modal-header {
          display: flex;
          justify-content: space-between;
          align-items: flex-start;
          padding: 20px 24px;
          border-bottom: 1px solid var(--cyber-border);
          background: linear-gradient(135deg, var(--cyber-surface-glass) 0%, var(--cyber-surface-elevated) 100%);
        }

        .modal-header h2 {
          margin: 0;
          font-size: 20px;
          font-weight: 700;
          color: var(--cyber-neon-cyan);
          text-transform: uppercase;
          letter-spacing: 2px;
          text-shadow: 0 0 10px var(--cyber-glow-cyan);
          font-family: var(--font-mono);
        }

        .modal-subtitle {
          margin: 4px 0 0 0;
          font-size: 13px;
          color: var(--cyber-text-secondary);
          font-family: var(--font-sans);
        }

        .close-button {
          background: var(--cyber-surface-glass);
          border: 1px solid var(--cyber-neon-pink);
          color: var(--cyber-neon-pink);
          font-size: 20px;
          cursor: pointer;
          padding: 0;
          width: 36px;
          height: 36px;
          display: flex;
          align-items: center;
          justify-content: center;
          transition: box-shadow 0.2s ease, transform 0.2s ease;
          clip-path: polygon(6px 0, 100% 0, 100% calc(100% - 6px), calc(100% - 6px) 100%, 0 100%, 0 6px);
          box-shadow: 0 0 8px rgba(255, 20, 147, 0.3);
        }

        .close-button:hover {
          box-shadow: 0 0 15px rgba(255, 20, 147, 0.5);
          transform: rotate(90deg);
        }

        .messages-container {
          flex: 1;
          overflow-y: auto;
          padding: 24px;
          display: flex;
          flex-direction: column;
          gap: 16px;
        }

        .empty-state {
          display: flex;
          align-items: center;
          justify-content: center;
          height: 100%;
          color: #6b7280;
          font-style: italic;
        }

        .message {
          display: flex;
          flex-direction: column;
          gap: 8px;
          padding: 16px;
          max-width: 80%;
          position: relative;
          font-family: var(--font-sans);
        }

        .message.human {
          align-self: flex-end;
          background: var(--cyber-surface-glass);
          border: 1px solid var(--cyber-neon-cyan);
          border-left: 3px solid var(--cyber-neon-cyan);
          clip-path: polygon(12px 0, 100% 0, 100% calc(100% - 12px), calc(100% - 12px) 100%, 0 100%, 0 12px);
          box-shadow: 0 0 14px oklch(85% 0.155 198 / 0.18);
        }

        .message.aenea {
          align-self: flex-start;
          background: var(--cyber-surface-glass);
          border: 1px solid var(--cyber-neon-lime);
          border-left: 3px solid var(--cyber-neon-lime);
          clip-path: polygon(12px 0, 100% 0, 100% calc(100% - 12px), calc(100% - 12px) 100%, 0 100%, 0 12px);
          box-shadow: 0 0 14px oklch(84% 0.2 146 / 0.18);
        }

        .message-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          font-size: 12px;
        }

        .message-role {
          font-weight: 600;
          color: #f9fafb;
        }

        .message-time {
          color: #9ca3af;
        }

        .message-system-clock {
          font-family: monospace;
          font-size: 11px;
          color: #9ca3af;
          margin-bottom: 4px;
        }

        .message-immediate-reaction {
          font-style: italic;
          color: #d1d5db;
          font-size: 13px;
          margin-bottom: 8px;
          opacity: 0.9;
        }

        .message-content {
          color: #e5e7eb;
          line-height: 1.6;
          white-space: pre-wrap;
          word-wrap: break-word;
        }

        .message-new-question {
          margin-top: 12px;
          padding: 8px 12px;
          background: rgba(59, 130, 246, 0.15);
          border-left: 3px solid #3b82f6;
          border-radius: 4px;
          font-size: 13px;
          color: #dbeafe;
        }

        .message-new-question strong {
          display: block;
          margin-bottom: 4px;
          font-size: 11px;
          text-transform: uppercase;
          letter-spacing: 0.5px;
        }

        .message-emotional-state {
          margin-top: 8px;
          padding: 6px 10px;
          background: rgba(236, 72, 153, 0.15);
          border-left: 3px solid #ec4899;
          border-radius: 4px;
          font-size: 12px;
          color: #fbcfe8;
        }

        .message-emotional-state strong {
          display: block;
          margin-bottom: 2px;
          font-size: 10px;
          text-transform: uppercase;
          letter-spacing: 0.5px;
        }

        .input-container {
          padding: 24px;
          border-top: 1px solid #374151;
          display: flex;
          gap: 12px;
          flex-direction: column;
        }

        .message-input {
          background: var(--cyber-surface-glass);
          border: 1px solid var(--cyber-border);
          padding: 12px;
          color: var(--cyber-text-primary);
          font-family: var(--font-sans);
          font-size: 14px;
          line-height: 1.5;
          resize: none;
          width: 100%;
          transition: border-color 0.2s ease, box-shadow 0.2s ease;
        }

        .message-input:focus {
          outline: none;
          border-color: var(--cyber-neon-cyan);
          box-shadow: 0 0 12px var(--cyber-glow-cyan);
        }

        .message-input::placeholder {
          color: var(--cyber-text-dim);
        }

        .message-input:disabled {
          opacity: 0.5;
          cursor: not-allowed;
        }

        .send-button {
          background: var(--cyber-surface-elevated);
          border: 1px solid var(--cyber-neon-lime);
          padding: 10px 22px;
          color: var(--cyber-neon-lime);
          font-weight: 600;
          cursor: pointer;
          transition: box-shadow 0.2s ease, transform 0.2s ease;
          align-self: flex-end;
          display: flex;
          align-items: center;
          gap: 8px;
          text-transform: uppercase;
          letter-spacing: 1px;
          clip-path: polygon(8px 0, 100% 0, 100% calc(100% - 8px), calc(100% - 8px) 100%, 0 100%, 0 8px);
          box-shadow: 0 0 10px var(--cyber-glow-lime);
          font-family: var(--font-mono);
        }

        .send-button:hover:not(:disabled) {
          box-shadow: 0 0 20px var(--cyber-glow-lime);
          transform: translateY(-2px);
        }

        .send-button:disabled {
          border-color: var(--cyber-text-dim);
          color: var(--cyber-text-dim);
          cursor: not-allowed;
          box-shadow: none;
        }

        @media (max-width: 640px) {
          .modal-container {
            max-height: 100vh;
            height: 100vh;
            border-radius: 0;
          }

          .modal-header {
            padding: 16px;
          }

          .modal-header h2 {
            font-size: 20px;
          }

          .messages-container {
            padding: 16px;
          }

          .message {
            max-width: 90%;
          }

          .input-container {
            padding: 16px;
          }
        }
      `}</style>
    </>
  );
};

export default DialogueModal;
