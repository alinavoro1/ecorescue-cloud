import React, { useState, useEffect } from 'react';
import api from '../services/api';
import { useDialog } from '../context/useDialog';

export default function CategoriesPage() {
  const { showConfirm, showAlert } = useDialog();
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [name, setName] = useState('');
  const [editingCategory, setEditingCategory] = useState(null);
  const [editName, setEditName] = useState('');
  const [viewingCategory, setViewingCategory] = useState(null);

  // Bumped after create/update/delete to load the list again
  const [reloadKey, setReloadKey] = useState(0);
  const reload = () => setReloadKey((k) => k + 1);

  useEffect(() => {
    let ignore = false;
    api.get('/api/categories')
      .then((res) => {
        if (!ignore) setCategories(res.data);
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
      await api.post('/api/categories', { name });
      setName('');
      setShowCreate(false);
      reload();
    } catch (err) {
      await showAlert({ title: 'Error', message: err.response?.data?.error || 'Failed to create category' });
    }
  };

  const handleUpdate = async (e) => {
    e.preventDefault();
    if (!editName.trim() || !editingCategory) return;
    try {
      await api.put(`/api/categories/${editingCategory.id}`, { name: editName });
      setEditingCategory(null);
      setEditName('');
      reload();
    } catch (err) {
      await showAlert({ title: 'Error', message: err.response?.data?.error || 'Failed to update category' });
    }
  };

  const handleDelete = async (id) => {
    const confirmed = await showConfirm({
      title: 'Delete category',
      message: 'Are you sure you want to delete this category?',
      confirmText: 'Delete',
      variant: 'danger',
    });
    if (!confirmed) return;
    try {
      await api.delete(`/api/categories/${id}`);
      if (viewingCategory?.id === id) setViewingCategory(null);
      reload();
    } catch (err) {
      await showAlert({ title: 'Error', message: err.response?.data?.error || 'Failed to delete category' });
    }
  };

  // View detail state
  if (viewingCategory) {
    return (
      <div style={{ maxWidth: '600px', margin: '0 auto' }}>
        <div className="eco-page-header">
          <h1>{viewingCategory.name}</h1>
          <button onClick={() => setViewingCategory(null)} className="eco-btn eco-btn-ghost">← Back</button>
        </div>

        <div className="eco-detail-card">
          <div className="eco-detail-row">
            <span className="eco-detail-label">ID</span>
            <span className="eco-detail-value">{viewingCategory.id}</span>
          </div>
          <div className="eco-detail-row">
            <span className="eco-detail-label">Name</span>
            <span className="eco-detail-value">{viewingCategory.name}</span>
          </div>

          <div className="eco-detail-actions">
            <button
              onClick={() => {
                setEditingCategory(viewingCategory);
                setEditName(viewingCategory.name);
                setViewingCategory(null);
              }}
              className="eco-btn eco-btn-primary"
            >
              Edit
            </button>
            <button
              onClick={() => handleDelete(viewingCategory.id)}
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
          <h1>New Category</h1>
          <button onClick={() => setShowCreate(false)} className="eco-btn eco-btn-ghost">← Back</button>
        </div>

        <div className="eco-form-card">
          <p className="eco-form-title">Category Details</p>
          <form onSubmit={handleCreate}>
            <div className="eco-form-group">
              <label htmlFor="cat_name">Name</label>
              <input
                id="cat_name"
                type="text"
                className="eco-form-control"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Pastry, Vegan, Sushi"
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
                Create Category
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
  if (editingCategory) {
    return (
      <div style={{ maxWidth: '600px', margin: '0 auto' }}>
        <div className="eco-page-header">
          <h1>Edit Category</h1>
          <button onClick={() => setEditingCategory(null)} className="eco-btn eco-btn-ghost">← Back</button>
        </div>

        <div className="eco-form-card">
          <p className="eco-form-title">Edit Details</p>
          <form onSubmit={handleUpdate}>
            <div className="eco-form-group">
              <label htmlFor="edit_cat_name">Name</label>
              <input
                id="edit_cat_name"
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
                onClick={() => setEditingCategory(null)}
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
        <h1>Categories</h1>
        <button onClick={() => setShowCreate(true)} className="eco-btn eco-btn-primary">
          + New Category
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
              ) : categories.length === 0 ? (
                <tr>
                  <td colSpan="3">
                    <div className="eco-empty">No categories found.</div>
                  </td>
                </tr>
              ) : (
                categories.map((cat) => (
                  <tr key={cat.id}>
                    <td className="id-cell" style={{ textAlign: 'center' }}>#{cat.id}</td>
                    <td style={{ paddingLeft: '24px' }}>
                      <a
                        href={`#category-${cat.id}`}
                        onClick={(e) => {
                          e.preventDefault();
                          setViewingCategory(cat);
                        }}
                        className="table-link"
                      >
                        {cat.name}
                      </a>
                    </td>
                    <td style={{ textAlign: 'right', paddingRight: '24px' }}>
                      <div style={{ display: 'flex', gap: '6px', justifyContent: 'flex-end' }}>
                        <button
                          onClick={() => {
                            setEditingCategory(cat);
                            setEditName(cat.name);
                          }}
                          className="eco-btn eco-btn-ghost"
                          style={{ padding: '6px 14px', fontSize: '13px' }}
                        >
                          Edit
                        </button>
                        <button
                          onClick={() => handleDelete(cat.id)}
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
