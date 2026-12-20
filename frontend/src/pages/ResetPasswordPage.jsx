import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import api from '../services/api';

const MIN_PASSWORD_LENGTH = 6;
const inputStyle = { width: '100%', padding: '10px 12px', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)', fontSize: '14px' };
const labelStyle = { display: 'block', fontWeight: 600, marginBottom: '6px', color: 'var(--text)', fontSize: '14px' };
const errorStyle = { background: '#fee', border: '1px solid #fca', borderRadius: 'var(--radius-sm)', padding: '12px 14px', marginBottom: '20px', color: 'var(--danger)', fontSize: '14px' };
const successStyle = { background: '#ecfdf5', border: '1px solid #a7f3d0', borderRadius: 'var(--radius-sm)', padding: '12px 14px', marginBottom: '20px', color: '#065f46', fontSize: '14px' };

export default function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') || '';
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState(token ? null : 'This reset link is incomplete. Please use the link from the email.');
  const [doneMessage, setDoneMessage] = useState(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);

    if (password.length < MIN_PASSWORD_LENGTH) {
      setError(`The password must have at least ${MIN_PASSWORD_LENGTH} characters.`);
      return;
    }
    if (password !== confirmPassword) {
      setError('The two passwords do not match.');
      return;
    }

    setLoading(true);
    try {
      const res = await api.post('/api/auth/reset-password', { token, password });
      setDoneMessage(res.data.message);
    } catch (err) {
      setError(err.response?.data?.error || 'Something went wrong. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '60vh' }}>
      <div className="eco-form-card" style={{ maxWidth: '450px', width: '100%' }}>
        <h1 style={{ fontSize: '1.8rem', margin: '0 0 8px 0', textAlign: 'center', color: 'var(--primary)' }}>Choose a new password</h1>
        <p style={{ textAlign: 'center', color: 'var(--text-muted)', margin: '0 0 28px 0' }}>
          After the change you will be logged out on all your devices.
        </p>

        {error && <div style={errorStyle}>⚠️ {error}</div>}

        {doneMessage ? (
          <>
            <div style={successStyle}>
              <i className="bi bi-check-circle" style={{ marginRight: '6px' }}></i>
              {doneMessage}
            </div>
            <Link
              to="/login"
              className="eco-btn eco-btn-primary"
              style={{ width: '100%', justifyContent: 'center', fontSize: '15px', padding: '12px 20px' }}
            >
              Sign in
            </Link>
          </>
        ) : (
          token && (
            <form onSubmit={handleSubmit}>
              <div style={{ marginBottom: '18px' }}>
                <label htmlFor="password" style={labelStyle}>New password</label>
                <input
                  type="password"
                  id="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="eco-input"
                  required
                  autoFocus
                  autoComplete="new-password"
                  placeholder={`At least ${MIN_PASSWORD_LENGTH} characters`}
                  style={inputStyle}
                />
              </div>

              <div style={{ marginBottom: '24px' }}>
                <label htmlFor="confirmPassword" style={labelStyle}>Repeat the new password</label>
                <input
                  type="password"
                  id="confirmPassword"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="eco-input"
                  required
                  autoComplete="new-password"
                  style={inputStyle}
                />
              </div>

              <button
                type="submit"
                className="eco-btn eco-btn-primary"
                disabled={loading}
                style={{ width: '100%', justifyContent: 'center', fontSize: '15px', padding: '12px 20px' }}
              >
                {loading ? 'Saving...' : 'Save new password'}
              </button>
            </form>
          )
        )}

        <div style={{ marginTop: '20px', textAlign: 'center', paddingTop: '20px', borderTop: '1px solid var(--border)' }}>
          <Link to="/forgot-password" style={{ color: 'var(--primary)', fontWeight: 600, fontSize: '14px' }}>
            Ask for a new link
          </Link>
        </div>
      </div>
    </div>
  );
}
