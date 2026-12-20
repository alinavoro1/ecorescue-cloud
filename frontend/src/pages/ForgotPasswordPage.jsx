import { useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../services/api';

const inputStyle = { width: '100%', padding: '10px 12px', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)', fontSize: '14px' };
const errorStyle = { background: '#fee', border: '1px solid #fca', borderRadius: 'var(--radius-sm)', padding: '12px 14px', marginBottom: '20px', color: 'var(--danger)', fontSize: '14px' };
const successStyle = { background: '#ecfdf5', border: '1px solid #a7f3d0', borderRadius: 'var(--radius-sm)', padding: '12px 14px', marginBottom: '20px', color: '#065f46', fontSize: '14px' };

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [error, setError] = useState(null);
  const [sentMessage, setSentMessage] = useState(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);

    const trimmedEmail = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setError('Please enter a valid email address.');
      return;
    }

    setLoading(true);
    try {
      const res = await api.post('/api/auth/forgot-password', { email: trimmedEmail });
      setSentMessage(res.data.message);
    } catch (err) {
      setError(err.response?.data?.error || 'Something went wrong. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '60vh' }}>
      <div className="eco-form-card" style={{ maxWidth: '450px', width: '100%' }}>
        <h1 style={{ fontSize: '1.8rem', margin: '0 0 8px 0', textAlign: 'center', color: 'var(--primary)' }}>Forgot your password?</h1>
        <p style={{ textAlign: 'center', color: 'var(--text-muted)', margin: '0 0 28px 0' }}>
          Enter the email of your account and we will send you a link to choose a new password.
        </p>

        {error && <div style={errorStyle}>⚠️ {error}</div>}

        {sentMessage ? (
          <div style={successStyle}>
            <i className="bi bi-envelope-check" style={{ marginRight: '6px' }}></i>
            {sentMessage} The link is valid for 1 hour.
          </div>
        ) : (
          <form onSubmit={handleSubmit}>
            <div style={{ marginBottom: '24px' }}>
              <label htmlFor="email" style={{ display: 'block', fontWeight: 600, marginBottom: '6px', color: 'var(--text)', fontSize: '14px' }}>Email Address</label>
              <input
                type="email"
                id="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="eco-input"
                required
                autoFocus
                placeholder="your@email.com"
                style={inputStyle}
              />
            </div>

            <button
              type="submit"
              className="eco-btn eco-btn-primary"
              disabled={loading}
              style={{ width: '100%', justifyContent: 'center', fontSize: '15px', padding: '12px 20px' }}
            >
              {loading ? 'Sending...' : 'Send reset link'}
            </button>
          </form>
        )}

        <div style={{ marginTop: '20px', textAlign: 'center', paddingTop: '20px', borderTop: '1px solid var(--border)' }}>
          <Link to="/login" style={{ color: 'var(--primary)', fontWeight: 600, fontSize: '14px' }}>
            <i className="bi bi-arrow-left"></i> Back to sign in
          </Link>
        </div>
      </div>
    </div>
  );
}
