import React, { createContext, useContext, useState, useCallback, useEffect, useRef } from 'react';

const DialogContext = createContext(null);

const VARIANT_STYLES = {
  primary: { icon: 'bi-question-circle-fill', color: '#059669', bg: '#ecfdf5', btnBg: '#059669' },
  success: { icon: 'bi-check-circle-fill', color: '#10b981', bg: '#ecfdf5', btnBg: '#10b981' },
  warning: { icon: 'bi-exclamation-triangle-fill', color: '#d97706', bg: '#fffbeb', btnBg: '#d97706' },
  danger: { icon: 'bi-exclamation-octagon-fill', color: '#dc2626', bg: '#fef2f2', btnBg: '#dc2626' },
};

export function DialogProvider({ children }) {
  const [dialog, setDialog] = useState(null);
  const resolverRef = useRef(null);

  const closeWith = useCallback((result) => {
    const resolve = resolverRef.current;
    resolverRef.current = null;
    setDialog(null);
    if (resolve) resolve(result);
  }, []);

  const showConfirm = useCallback(({
    title = 'Confirmare',
    message,
    confirmText = 'Confirmă',
    cancelText = 'Anulează',
    variant = 'primary',
  }) => {
    return new Promise((resolve) => {
      resolverRef.current = resolve;
      setDialog({ type: 'confirm', title, message, confirmText, cancelText, variant });
    });
  }, []);

  const showAlert = useCallback(({
    title = 'Atenție',
    message,
    buttonText = 'OK',
    variant = 'danger',
  }) => {
    return new Promise((resolve) => {
      resolverRef.current = resolve;
      setDialog({ type: 'alert', title, message, buttonText, variant });
    });
  }, []);

  useEffect(() => {
    if (!dialog) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        closeWith(dialog.type === 'confirm' ? false : undefined);
      } else if (e.key === 'Enter') {
        e.preventDefault();
        closeWith(dialog.type === 'confirm' ? true : undefined);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [dialog, closeWith]);

  const theme = dialog ? (VARIANT_STYLES[dialog.variant] || VARIANT_STYLES.primary) : null;

  return (
    <DialogContext.Provider value={{ showConfirm, showAlert }}>
      {children}

      {dialog && theme && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => closeWith(dialog.type === 'confirm' ? false : undefined)}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.55)',
            backdropFilter: 'blur(3px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 9999,
            padding: '16px',
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              background: '#ffffff',
              borderRadius: '16px',
              maxWidth: '420px',
              width: '100%',
              padding: '24px',
              boxShadow: '0 20px 50px rgba(15, 23, 42, 0.25)',
              border: '1px solid #e2e8f0',
              animation: 'ecoModalPop 0.16s ease-out',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: '14px', marginBottom: '18px' }}>
              <div
                style={{
                  width: '42px',
                  height: '42px',
                  borderRadius: '12px',
                  background: theme.bg,
                  color: theme.color,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: '1.3rem',
                  flexShrink: 0,
                }}
              >
                <i className={`bi ${theme.icon}`}></i>
              </div>
              <div style={{ flex: 1 }}>
                <h3 style={{ margin: '0 0 6px', fontSize: '1.1rem', fontWeight: 800, color: '#0f172a' }}>
                  {dialog.title}
                </h3>
                <p style={{ margin: 0, fontSize: '14px', lineHeight: 1.5, color: '#475569' }}>
                  {dialog.message}
                </p>
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '20px' }}>
              {dialog.type === 'confirm' && (
                <button
                  type="button"
                  onClick={() => closeWith(false)}
                  className="eco-btn eco-btn-ghost"
                  style={{
                    padding: '9px 18px',
                    borderRadius: '10px',
                    border: '1px solid #cbd5e1',
                    background: '#f8fafc',
                    color: '#334155',
                    fontWeight: 600,
                    fontSize: '14px',
                    cursor: 'pointer',
                  }}
                >
                  {dialog.cancelText}
                </button>
              )}
              <button
                type="button"
                autoFocus
                onClick={() => closeWith(dialog.type === 'confirm' ? true : undefined)}
                style={{
                  padding: '9px 20px',
                  borderRadius: '10px',
                  border: 'none',
                  background: theme.btnBg,
                  color: '#ffffff',
                  fontWeight: 700,
                  fontSize: '14px',
                  cursor: 'pointer',
                }}
              >
                {dialog.type === 'confirm' ? dialog.confirmText : dialog.buttonText}
              </button>
            </div>
          </div>
        </div>
      )}
    </DialogContext.Provider>
  );
}

export function useDialog() {
  const ctx = useContext(DialogContext);
  if (!ctx) {
    throw new Error('useDialog must be used within a DialogProvider');
  }
  return ctx;
}

