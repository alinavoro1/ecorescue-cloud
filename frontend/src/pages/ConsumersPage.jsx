import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import api from '../services/api';
import Pagination from '../components/Pagination';
import usePagination from '../hooks/usePagination';
import { useAuth } from '../context/useAuth';
import { useDialog } from '../context/useDialog';

export default function ConsumersPage() {
  const { isAdmin } = useAuth();
  const { showAlert } = useDialog();
  const [consumers, setConsumers] = useState([]);
  const [loading, setLoading] = useState(true);

  // Quick account creation modal from list
  const [selectedConsumer, setSelectedConsumer] = useState(null);
  const [accountEmail, setAccountEmail] = useState('');
  const [accountPassword, setAccountPassword] = useState('');
  const [creatingAccount, setCreatingAccount] = useState(false);
  const [message, setMessage] = useState(null);
  const consumersPage = usePagination(consumers, 15);

  // Bumped after create/update/delete to load the list again
  const [reloadKey, setReloadKey] = useState(0);
  const reload = () => setReloadKey((k) => k + 1);

  useEffect(() => {
    let ignore = false;
    api.get('/api/consumers')
      .then((res) => {
        if (!ignore) setConsumers(res.data);
      })
      .catch((err) => console.error(err))
      .finally(() => {
        if (!ignore) setLoading(false);
      });
    return () => {
      ignore = true;
    };
  }, [reloadKey]);

  const notify = (type, text) => {
    setMessage({ type, text });
    setTimeout(() => {
      setMessage((cur) => (cur?.text === text ? null : cur));
    }, 4000);
  };

  const handleCreateAccount = async (e) => {
    e.preventDefault();
    if (!selectedConsumer) return;
    setCreatingAccount(true);
    try {
      await api.post(`/api/consumers/${selectedConsumer.id}/create-account`, {
        email: accountEmail.trim(),
        password: accountPassword,
      });
      notify('success', `The account for ${selectedConsumer.firstName} ${selectedConsumer.lastName} has been created!`);
      setSelectedConsumer(null);
      setAccountEmail('');
      setAccountPassword('');
      reload();
    } catch (err) {
      await showAlert({ title: 'Error', message: err.response?.data?.error || 'Could not create the account.' });
    } finally {
      setCreatingAccount(false);
    }
  };

  return (
    <div style={{ maxWidth: '1000px', margin: '0 auto', paddingBottom: '40px' }}>
      <div className="eco-page-header" style={{ marginBottom: '24px' }}>
        <h1 style={{ margin: 0, fontSize: '1.75rem' }}>👥 Customers & Users</h1>
        <p style={{ color: 'var(--text-muted)', margin: '4px 0 0', fontSize: '14px' }}>
          Manage customer profiles, check their activity and set up credentials for customers without an account.
        </p>
      </div>

      {message && (
        <div
          style={{
            padding: '12px 18px',
            borderRadius: '10px',
            marginBottom: '20px',
            background: message.type === 'success' ? '#ecfdf5' : '#fee',
            border: `1px solid ${message.type === 'success' ? '#10b981' : '#fca'}`,
            color: message.type === 'success' ? '#047857' : '#b91c1c',
            fontWeight: 600,
            fontSize: '14px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}
        >
          <span>{message.text}</span>
          <button
            type="button"
            onClick={() => setMessage(null)}
            style={{ background: 'none', border: 'none', cursor: 'pointer', fontWeight: 800 }}
          >
            ✕
          </button>
        </div>
      )}

      <div className="eco-table-wrap">
        <div style={{ overflowX: 'auto' }}>
          <table className="eco-table" style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr>
                <th style={{ width: '70px', textAlign: 'center' }}>ID</th>
                <th>Full Name</th>
                <th>Phone</th>
                <th>Email / Account</th>
                <th style={{ textAlign: 'center', width: '110px' }}>Orders</th>
                <th style={{ textAlign: 'center', width: '190px' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan="6" style={{ textAlign: 'center', padding: '40px' }}>
                    <div className="spinner-border text-success" role="status"></div>
                  </td>
                </tr>
              ) : consumers.length > 0 ? (
                consumersPage.pageItems.map((c) => (
                  <tr key={c.id}>
                    <td className="id-cell" style={{ textAlign: 'center' }}>#{c.id}</td>
                    <td>
                      <Link
                        to={`/consumers/${c.id}`}
                        style={{ fontWeight: 700, color: 'var(--text)', textDecoration: 'none' }}
                      >
                        {c.firstName} {c.lastName}
                      </Link>
                    </td>
                    <td style={{ color: 'var(--text-muted)' }}>{c.phoneNumber || '–'}</td>
                    <td>
                      {c.hasAccount ? (
                        <span style={{ fontSize: '13px', fontWeight: 600, color: '#047857' }}>
                          ✓ {c.email}
                        </span>
                      ) : (
                        <span
                          style={{
                            fontSize: '11px',
                            fontWeight: 700,
                            padding: '3px 8px',
                            borderRadius: '12px',
                            background: '#fef3c7',
                            color: '#b45309',
                          }}
                        >
                          ⚠️ No account
                        </span>
                      )}
                    </td>
                    <td style={{ textAlign: 'center' }}>
                      <span className="badge badge-green">{c.ordersCount || 0} orders</span>
                    </td>
                    <td style={{ textAlign: 'center' }}>
                      <div style={{ display: 'inline-flex', gap: '8px', alignItems: 'center' }}>
                        <Link
                          to={`/consumers/${c.id}`}
                          className="eco-btn eco-btn-outline"
                          style={{ padding: '6px 12px', fontSize: '12px' }}
                        >
                          👁️ Details
                        </Link>

                        {isAdmin && !c.hasAccount && (
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedConsumer(c);
                              setAccountEmail('');
                              setAccountPassword('');
                            }}
                            className="eco-btn eco-btn-primary"
                            style={{ padding: '6px 12px', fontSize: '12px', background: '#8b5cf6', border: 'none' }}
                            title="Add an email and password for this customer"
                          >
                            🔑 Account
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="6"><div className="eco-empty">No customers found.</div></td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <Pagination page={consumersPage.page} totalPages={consumersPage.totalPages} totalItems={consumersPage.totalItems} onPageChange={consumersPage.setPage} />
      </div>

      {/* Account Creation Modal */}
      {selectedConsumer && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0,0,0,0.5)',
            zIndex: 1050,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '20px',
          }}
          onClick={() => setSelectedConsumer(null)}
        >
          <div
            style={{
              background: '#fff',
              borderRadius: '16px',
              maxWidth: '460px',
              width: '100%',
              padding: '28px',
              boxShadow: '0 10px 40px rgba(0,0,0,0.2)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <h3 style={{ margin: '0 0 8px', fontSize: '1.25rem', fontWeight: 800 }}>
              🔑 Creare Cont pentru {selectedConsumer.firstName} {selectedConsumer.lastName}
            </h3>
            <p style={{ color: 'var(--text-muted)', fontSize: '13px', marginBottom: '18px' }}>
              Set the login credentials for this customer. Once created, the credentials become active and can no longer be edited by the administrator.
            </p>

            <form onSubmit={handleCreateAccount}>
              <div style={{ marginBottom: '14px' }}>
                <label style={{ fontSize: '13px', fontWeight: 700, display: 'block', marginBottom: '6px' }}>
                  Email Address
                </label>
                <input
                  type="email"
                  value={accountEmail}
                  onChange={(e) => setAccountEmail(e.target.value)}
                  required
                  placeholder="user@example.com"
                  className="eco-input"
                  style={{ width: '100%', padding: '10px 14px', border: '1px solid var(--border)', borderRadius: '8px' }}
                />
              </div>

              <div style={{ marginBottom: '22px' }}>
                <label style={{ fontSize: '13px', fontWeight: 700, display: 'block', marginBottom: '6px' }}>
                  Initial Password
                </label>
                <input
                  type="password"
                  value={accountPassword}
                  onChange={(e) => setAccountPassword(e.target.value)}
                  required
                  placeholder="At least 6 characters"
                  className="eco-input"
                  style={{ width: '100%', padding: '10px 14px', border: '1px solid var(--border)', borderRadius: '8px' }}
                />
              </div>

              <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end' }}>
                <button
                  type="button"
                  onClick={() => setSelectedConsumer(null)}
                  className="eco-btn eco-btn-cancel"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creatingAccount}
                  className="eco-btn eco-btn-primary"
                >
                  {creatingAccount ? 'Creating...' : 'Create Account'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
