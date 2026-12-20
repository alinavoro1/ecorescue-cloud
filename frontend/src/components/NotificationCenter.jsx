import React, { useState, useEffect, useRef } from 'react';
import api from '../services/api';
import { useAuth } from '../context/useAuth';

// Resolves with the notifications payload, or null if the request failed
const loadNotifications = () =>
  api.get('/api/notifications')
    .then((res) => res.data)
    .catch(() => null);

export default function NotificationCenter() {
  const { isAuthenticated } = useAuth();
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef(null);

  // Loads the notifications; failures are ignored (e.g. the session just ended)
  const fetchNotifications = () =>
    loadNotifications().then((data) => {
      if (!data) return;
      setNotifications(data.notifications || []);
      setUnreadCount(data.unreadCount || 0);
    });

  useEffect(() => {
    if (!isAuthenticated) return undefined;
    const load = () =>
      loadNotifications().then((data) => {
        if (!data) return;
        setNotifications(data.notifications || []);
        setUnreadCount(data.unreadCount || 0);
      });
    load();
    const interval = setInterval(load, 15000); // Check every 15s
    return () => clearInterval(interval);
  }, [isAuthenticated]);

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleMarkAsRead = async (id) => {
    try {
      await api.post(`/api/notifications/${id}/read`);
      setNotifications((prev) =>
        prev.map((n) => (n.id === id ? { ...n, isRead: true } : n))
      );
      setUnreadCount((c) => Math.max(0, c - 1));
    } catch {}
  };

  const handleMarkAllRead = async () => {
    try {
      await api.post('/api/notifications/read-all');
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
      setUnreadCount(0);
    } catch {}
  };

  if (!isAuthenticated) return null;

  const getTypeIcon = (type) => {
    const iconStyle = { fontSize: '1.1rem' };
    switch (type) {
      case 'reservation_created':
        return <i className="bi bi-bag-check" style={{ ...iconStyle, color: '#10b981' }}></i>;
      case 'business_new_order':
        return <i className="bi bi-box-seam" style={{ ...iconStyle, color: '#3b82f6' }}></i>;
      case 'reservation_cancelled':
        return <i className="bi bi-x-circle" style={{ ...iconStyle, color: '#ef4444' }}></i>;
      case 'reservation_expired':
        return <i className="bi bi-hourglass-bottom" style={{ ...iconStyle, color: '#f59e0b' }}></i>;
      case 'order_fulfilled':
        return <i className="bi bi-check2-circle" style={{ ...iconStyle, color: '#8b5cf6' }}></i>;
      default:
        return <i className="bi bi-bell" style={{ ...iconStyle, color: '#94a3b8' }}></i>;
    }
  };

  return (
    <div style={{ position: 'relative', display: 'inline-block' }} ref={dropdownRef}>
      <button
        type="button"
        onClick={() => {
          setIsOpen(!isOpen);
          fetchNotifications();
        }}
        style={{
          background: 'none',
          border: 'none',
          padding: '6px 10px',
          cursor: 'pointer',
          position: 'relative',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: 'var(--text)',
          fontSize: '1.25rem',
          borderRadius: '8px',
        }}
        title="Notifications"
      >
        <span><i className="bi bi-bell-fill" style={{ fontSize: '1.1rem' }}></i></span>
        {unreadCount > 0 && (
          <span
            style={{
              position: 'absolute',
              top: '2px',
              right: '2px',
              background: '#ef4444',
              color: '#fff',
              fontSize: '10px',
              fontWeight: 800,
              padding: '1px 5px',
              borderRadius: '999px',
              minWidth: '16px',
              textAlign: 'center',
              boxShadow: '0 0 0 2px #fff',
              animation: 'pulse 2s infinite',
            }}
          >
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {isOpen && (
        <div
          style={{
            position: 'absolute',
            right: 0,
            top: '44px',
            width: '360px',
            maxWidth: '90vw',
            background: '#fff',
            borderRadius: '14px',
            boxShadow: '0 12px 35px rgba(0,0,0,0.18)',
            border: '1px solid var(--border)',
            zIndex: 1100,
            overflow: 'hidden',
          }}
        >
          {/* Header */}
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              padding: '14px 18px',
              borderBottom: '1px solid var(--border)',
              background: '#f8fafc',
            }}
          >
            <div style={{ fontWeight: 800, fontSize: '15px', display: 'flex', alignItems: 'center', gap: '6px' }}>
              <span><i className="bi bi-bell-fill" style={{ fontSize: '1.1rem' }}></i></span> Notifications {unreadCount > 0 && <span className="badge badge-amber">{unreadCount} new</span>}
            </div>

            {unreadCount > 0 && (
              <button
                type="button"
                onClick={handleMarkAllRead}
                style={{
                  background: 'none',
                  border: 'none',
                  color: 'var(--primary)',
                  fontSize: '12px',
                  fontWeight: 700,
                  cursor: 'pointer',
                  padding: 0,
                }}
              >
                Mark all as read
              </button>
            )}
          </div>

          {/* List */}
          <div style={{ maxHeight: '380px', overflowY: 'auto' }}>
            {notifications.length > 0 ? (
              notifications.map((n) => (
                <div
                  key={n.id}
                  onClick={() => !n.isRead && handleMarkAsRead(n.id)}
                  style={{
                    padding: '12px 16px',
                    borderBottom: '1px solid #f1f5f9',
                    background: n.isRead ? '#fff' : '#f0fdf4',
                    cursor: n.isRead ? 'default' : 'pointer',
                    display: 'flex',
                    gap: '12px',
                    alignItems: 'flex-start',
                    transition: 'background 0.15s ease',
                  }}
                >
                  <span style={{ fontSize: '1.1rem', marginTop: '2px', display: 'flex', alignItems: 'center' }}>{getTypeIcon(n.type)}</span>
                  <div style={{ flex: 1 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                      <span style={{ fontWeight: n.isRead ? 600 : 800, fontSize: '13.5px', color: 'var(--text)' }}>
                        {n.title}
                      </span>
                      {!n.isRead && (
                        <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: '#10b981', display: 'inline-block' }}></span>
                      )}
                    </div>
                    <div style={{ fontSize: '12.5px', color: 'var(--text-muted)', marginTop: '3px', lineHeight: 1.35 }}>
                      {n.message}
                    </div>
                    <div style={{ fontSize: '11px', color: '#94a3b8', marginTop: '5px' }}>
                      {n.createdAt ? new Date(n.createdAt).toLocaleString('en-GB', { dateStyle: 'short', timeStyle: 'short' }) : ''}
                    </div>
                  </div>
                </div>
              ))
            ) : (
              <div style={{ padding: '30px 20px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '13px' }}>
                You have no notifications at the moment.
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

