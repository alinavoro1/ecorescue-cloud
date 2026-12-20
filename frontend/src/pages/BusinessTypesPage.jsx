import React, { useState, useEffect } from 'react';
import api from '../services/api';
import { useDialog } from '../context/useDialog';

export default function BusinessTypesPage() {
  const { showConfirm, showAlert } = useDialog();
  const [businessTypes, setBusinessTypes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [name, setName] = useState('');
  const [editingType, setEditingType] = useState(null);
  const [editName, setEditName] = useState('');
  const [viewingType, setViewingType] = useState(null);

  // Bumped after create/update/delete to load the list again
  const [reloadKey, setReloadKey] = useState(0);
  const reload = () => setReloadKey((k) => k + 1);

  useEffect(() => {
    let ignore = false;
    api.get('/api/business-types')
      .then((res) => {
        if (!ignore) setBusinessTypes(res.data);
      })
      .catch((err) => console.error(err))
      .finally(() => {
        if (!ignore) setLoading(false);
      });
    return () => {
      ignore = true;
    };
  }, [reloadKey]);

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!name.trim()) return;
    try {
      await api.post('/api/business-types', { name });
      setName('');
      setShowCreate(false);
      reload();
    } catch (err) {
      await showAlert({ title: 'Error', message: err.response?.data?.error || 'Failed to create business type' });
    }
  };

  const handleUpdate = async (e) => {
    e.preventDefault();
    if (!editName.trim() || !editingType) return;
    try {
      await api.put(`/api/business-types/${editingType.id}`, { name: editName });
      setEditingType(null);
      setEditName('');
      reload();
    } catch (err) {
      await showAlert({ title: 'Error', message: err.response?.data?.error || 'Failed to update business type' });
    }
  };

  const handleDelete = async (id) => {
    const confirmed = await showConfirm({
      title: 'Delete business type',
      message: 'Are you sure you want to delete this business type?',
      confirmText: 'Delete',
      variant: 'danger',
    });
    if (!confirmed) return;
    try {
      await api.delete(`/api/business-types/${id}`);
      if (viewingType?.id === id) setViewingType(null);
      reload();
    } catch (err) {
      await showAlert({ title: 'Error', message: err.response?.data?.error || 'Failed to delete business type' });
    }
  };

  // View detail state
  if (viewingType) {
    return (
      <div style={{ maxWidth: '600px', margin: '0 auto' }}>
        <div className="eco-page-header">
          <h1>{viewingType.name}</h1>
          <button onClick={() => setViewingType(null)} className="eco-btn eco-btn-ghost">← Back</button>
        </div>

        <div className="eco-detail-card">
          <div className="eco-detail-row">
            <span className="eco-detail-label">ID</span>
            <span className="eco-detail-value">{viewingType.id}</span>
          </div>
          <div className="eco-detail-row">
            <span className="eco-detail-label">Name</span>
            <span className="eco-detail-value">{viewingType.name}</span>
          </div>

          <div className="eco-detail-actions">
            <button
              onClick={() => {
                setEditingType(viewingType);
                setEditName(viewingType.name);
                setViewingType(null);
              }}
              className="eco-btn eco-btn-primary"
            >
              Edit
            </button>
            <button
              onClick={() => handleDelete(viewingType.id)}
              className="eco-btn eco-btn-danger"
            >
              Delete
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Create form state
  if (showCreate) {
    return (
      <div style={{ maxWidth: '600px', margin: '0 auto' }}>
        <div className="eco-page-header">
          <h1>New Type</h1>
          <button onClick={() => setShowCreate(false)} className="eco-btn eco-btn-ghost">← Back</button>
        </div>

        <div className="eco-form-card">
          <p className="eco-form-title">Business Type Details</p>
          <form onSubmit={handleCreate}>
            <div className="eco-form-group">
              <label htmlFor="type_name">Name</label>
              <input
                id="type_name"
                type="text"
                className="eco-form-control"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Bakery, Restaurant, Supermarket"
                required
                autoFocus
              />
            </div>
            <div style={{ display: 'flex', gap: '10px', marginTop: '24px' }}>
              <button
                type="submit"
                className="eco-btn eco-btn-primary"
                style={{ flex: 1, margin: 0, border: 'none', cursor: 'pointer', justifyContent: 'center' }}
              >
                Create Type
              </button>
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="eco-btn eco-btn-cancel"
                style={{ flex: 1, textAlign: 'center', display: 'inline-flex', justifyContent: 'center', alignItems: 'center' }}
              >
                Cancel
              </button>
            </div>
          </form>
        </div>
      </div>
    );
  }

  // Edit form state
  if (editingType) {
    return (
      <div style={{ maxWidth: '600px', margin: '0 auto' }}>
        <div className="eco-page-header">
          <h1>Edit Type</h1>
          <button onClick={() => setEditingType(null)} className="eco-btn eco-btn-ghost">← Back</button>
        </div>

        <div className="eco-form-card">
          <p className="eco-form-title">Edit Details</p>
          <form onSubmit={handleUpdate}>
            <div className="eco-form-group">
              <label htmlFor="edit_type_name">Name</label>
              <input
                id="edit_type_name"
                type="text"
                className="eco-form-control"
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                required
                autoFocus
              />
            </div>
            <div style={{ display: 'flex', gap: '10px', marginTop: '24px' }}>
              <button
                type="submit"
                className="eco-btn eco-btn-primary"
                style={{ flex: 1, margin: 0, border: 'none', cursor: 'pointer', justifyContent: 'center' }}
              >
                Save Changes
              </button>
              <button
                type="button"
                onClick={() => setEditingType(null)}
                className="eco-btn eco-btn-cancel"
                style={{ flex: 1, textAlign: 'center', display: 'inline-flex', justifyContent: 'center', alignItems: 'center' }}
              >
                Cancel
              </button>
            </div>
          </form>
        </div>
      </div>
    );
  }

  // Default List View
  return (
    <div style={{ maxWidth: '860px', margin: '0 auto' }}>
      <div className="eco-page-header">
        <h1>Business Types</h1>
        <button onClick={() => setShowCreate(true)} className="eco-btn eco-btn-primary">
          + New Type
        </button>
      </div>

      <div className="eco-table-wrap">
        <div style={{ overflowX: 'auto' }}>
          <table className="eco-table">
            <thead>
              <tr>
                <th style={{ width: '90px', textAlign: 'center' }}>ID</th>
                <th style={{ paddingLeft: '24px' }}>Name</th>
                <th style={{ width: '180px', textAlign: 'right', paddingRight: '24px' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan="3" style={{ textAlign: 'center', padding: '32px' }}>
                    <div className="spinner-border text-success" role="status"></div>
                  </td>
                </tr>
              ) : businessTypes.length === 0 ? (
                <tr>
                  <td colSpan="3">
                    <div className="eco-empty">No business types found.</div>
                  </td>
                </tr>
              ) : (
                businessTypes.map((bt) => (
                  <tr key={bt.id}>
                    <td className="id-cell" style={{ textAlign: 'center' }}>#{bt.id}</td>
                    <td style={{ paddingLeft: '24px' }}>
                      <a
                        href={`#type-${bt.id}`}
                        onClick={(e) => {
                          e.preventDefault();
                          setViewingType(bt);
                        }}
                        className="table-link"
                      >
                        {bt.name}
                      </a>
                    </td>
                    <td style={{ textAlign: 'right', paddingRight: '24px' }}>
                      <div style={{ display: 'flex', gap: '6px', justifyContent: 'flex-end' }}>
                        <button
                          onClick={() => {
                            setEditingType(bt);
                            setEditName(bt.name);
                          }}
                          className="eco-btn eco-btn-ghost"
                          style={{ padding: '6px 14px', fontSize: '13px' }}
                        >
                          Edit
                        </button>
                        <button
                          onClick={() => handleDelete(bt.id)}
                          className="eco-btn eco-btn-danger"
                          style={{ padding: '6px 14px', fontSize: '13px' }}
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
