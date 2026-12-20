import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/useAuth';

export default function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);
  const { login } = useAuth();
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setError('Please enter a valid email address.');
      return;
    }
    if (!password) {
      setError('Please enter your password.');
      return;
    }

    setLoading(true);

    try {
      const loggedUser = await login(trimmedEmail, password);
      const roles = loggedUser?.roles || [];
      if (roles.includes('ROLE_ADMIN')) {
        navigate('/');
      } else if (roles.includes('ROLE_BUSINESS') && loggedUser?.business?.id) {
        navigate(`/businesses/${loggedUser.business.id}`);
      } else {
        navigate('/packages');
      }
    } catch (err) {
      setError(err.response?.data?.error || 'Authentication failed. Please check your credentials.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '60vh' }}>
      <div className="eco-form-card" style={{ maxWidth: '450px', width: '100%' }}>
        <h1 style={{ fontSize: '1.8rem', margin: '0 0 8px 0', textAlign: 'center', color: 'var(--primary)' }}>Welcome back</h1>
        <p style={{ textAlign: 'center', color: 'var(--text-muted)', margin: '0 0 28px 0' }}>Sign in to your account</p>

        {error && (
          <div style={{ background: '#fee', border: '1px solid #fca', borderRadius: 'var(--radius-sm)', padding: '12px 14px', marginBottom: '20px', color: 'var(--danger)', fontSize: '14px' }}>
            ⚠️ {error}
          </div>
        )}

        <form onSubmit={handleSubmit}>
          <div style={{ marginBottom: '18px' }}>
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
              style={{ width: '100%', padding: '10px 12px', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)', fontSize: '14px' }}
            />
          </div>

          <div style={{ marginBottom: '24px' }}>
            <label htmlFor="password" style={{ display: 'block', fontWeight: 600, marginBottom: '6px', color: 'var(--text)', fontSize: '14px' }}>Password</label>
            <input
              type="password"
              id="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="eco-input"
              required
              placeholder="••••••••"
              style={{ width: '100%', padding: '10px 12px', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)', fontSize: '14px' }}
            />
            <div style={{ textAlign: 'right', marginTop: '6px' }}>
              <Link to="/forgot-password" style={{ color: 'var(--primary)', fontSize: '13px', fontWeight: 600 }}>
                Forgot password?
              </Link>
            </div>
          </div>

          <button
            type="submit"
            className="eco-btn eco-btn-primary"
            disabled={loading}
            style={{ width: '100%', justifyContent: 'center', fontSize: '15px', padding: '12px 20px' }}
          >
            {loading ? 'Signing in...' : 'Sign In'}
          </button>
        </form>

        <div style={{ marginTop: '20px', textAlign: 'center', paddingTop: '20px', borderTop: '1px solid var(--border)' }}>
          <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: '14px' }}>
            Don't have an account?{' '}
            <Link to="/register" style={{ color: 'var(--primary)', fontWeight: 600 }}>Register here</Link>
          </p>
        </div>
      </div>
    </div>
  );
}

