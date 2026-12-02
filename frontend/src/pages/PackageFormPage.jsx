import React, { useState, useEffect } from 'react';
import { useNavigate, useParams, Link } from 'react-router-dom';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';

export default function PackageFormPage() {
  const { id } = useParams();
  const isEdit = !!id;
  const navigate = useNavigate();
  const { user } = useAuth();

  const [categories, setCategories] = useState([]);
  const [formData, setFormData] = useState({
    name: '',
    description: '',
    price: '',
    originalPrice: '',
    discountPercentage: '',
    weightGrams: '',
    categoryId: '',
  });
  const [photo, setPhoto] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    api.get('/api/categories').then((res) => {
      setCategories(res.data);
      if (!isEdit && res.data.length > 0) {
        setFormData((prev) => ({ ...prev, categoryId: res.data[0].id }));
      }
    });

    if (isEdit) {
      api.get(`/api/packages/${id}`).then((res) => {
        const pkg = res.data;
        setFormData({
          name: pkg.name || '',
          description: pkg.description || '',
          price: pkg.price || '',
          originalPrice: pkg.originalPrice || '',
          discountPercentage: pkg.discountPercentage || '',
          weightGrams: pkg.weightGrams || '',
          categoryId: pkg.category?.id || '',
        });
      });
    }
  }, [id, isEdit]);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => {
      const updated = { ...prev, [name]: value };

      // Auto-compute discount percentage if original price and price are given
      if (name === 'originalPrice' || name === 'price') {
        const orig = name === 'originalPrice' ? parseFloat(value) : parseFloat(prev.originalPrice);
        const curr = name === 'price' ? parseFloat(value) : parseFloat(prev.price);
        if (orig > 0 && curr > 0 && orig > curr) {
          updated.discountPercentage = Math.round(((orig - curr) / orig) * 100);
        }
      }
      return updated;
    });
  };

  const handleFileChange = (e) => {
    if (e.target.files && e.target.files[0]) {
      setPhoto(e.target.files[0]);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const data = new FormData();
      data.append('name', formData.name);
      data.append('description', formData.description);
      data.append('price', formData.price);
      data.append('categoryId', formData.categoryId);
      if (formData.originalPrice) data.append('originalPrice', formData.originalPrice);
      if (formData.discountPercentage) data.append('discountPercentage', formData.discountPercentage);
      if (formData.weightGrams) data.append('weightGrams', formData.weightGrams);
      if (photo) data.append('photo', photo);

      if (isEdit) {
        await api.post(`/api/packages/${id}`, data, {
          headers: { 'Content-Type': 'multipart/form-data' },
        });
      } else {
        await api.post('/api/packages', data, {
          headers: { 'Content-Type': 'multipart/form-data' },
        });
      }

      navigate('/packages');
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to save package.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ maxWidth: '640px', margin: '0 auto' }}>
      <Link to="/packages" className="eco-btn eco-btn-ghost" style={{ marginBottom: '20px' }}>
        ← Cancel and back
      </Link>

      <div className="eco-form-card">
        <h1 style={{ fontSize: '1.6rem', fontWeight: 800, margin: '0 0 8px', color: 'var(--primary)' }}>
          {isEdit ? 'Edit Package' : 'Create New Surplus Package'}
        </h1>
        <p style={{ color: 'var(--text-muted)', margin: '0 0 24px' }}>
          List end-of-day surplus meals to help reduce food waste.
        </p>

        {error && <div className="alert alert-danger">{error}</div>}

        <form onSubmit={handleSubmit}>
          <div style={{ marginBottom: '16px' }}>
            <label style={{ display: 'block', fontWeight: 600, marginBottom: '6px' }}>Package Title</label>
            <input
              type="text"
              name="name"
              value={formData.name}
              onChange={handleChange}
              required
              className="eco-input"
              placeholder="e.g. Vegetarian Bakery Surprise Box"
              style={{ width: '100%', padding: '10px 12px', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)' }}
            />
          </div>

          <div style={{ marginBottom: '16px' }}>
            <label style={{ display: 'block', fontWeight: 600, marginBottom: '6px' }}>Category</label>
            <select
              name="categoryId"
              value={formData.categoryId}
              onChange={handleChange}
              required
              className="eco-input"
              style={{ width: '100%', padding: '10px 12px', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)' }}
            >
              {categories.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </div>

          <div className="row g-2 mb-3">
            <div className="col-4">
              <label style={{ display: 'block', fontWeight: 600, marginBottom: '6px' }}>Discounted Price (lei)</label>
              <input
                type="number"
                step="0.01"
                name="price"
                value={formData.price}
                onChange={handleChange}
                required
                className="eco-input"
                placeholder="15.00"
                style={{ width: '100%', padding: '10px 12px', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)' }}
              />
            </div>
            <div className="col-4">
              <label style={{ display: 'block', fontWeight: 600, marginBottom: '6px' }}>Original Price (lei)</label>
              <input
                type="number"
                step="0.01"
                name="originalPrice"
                value={formData.originalPrice}
                onChange={handleChange}
                className="eco-input"
                placeholder="30.00"
                style={{ width: '100%', padding: '10px 12px', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)' }}
              />
            </div>
            <div className="col-4">
              <label style={{ display: 'block', fontWeight: 600, marginBottom: '6px' }}>Discount (%)</label>
              <input
                type="number"
                name="discountPercentage"
                value={formData.discountPercentage}
                onChange={handleChange}
                className="eco-input"
                placeholder="50"
                style={{ width: '100%', padding: '10px 12px', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)' }}
              />
            </div>
          </div>

          <div style={{ marginBottom: '16px' }}>
            <label style={{ display: 'block', fontWeight: 600, marginBottom: '6px' }}>Weight (grams, optional)</label>
            <input
              type="number"
              min="1"
              step="1"
              name="weightGrams"
              value={formData.weightGrams}
              onChange={handleChange}
              className="eco-input"
              placeholder="e.g. 850 (if omitted, 1200 g is estimated for impact stats)"
              style={{ width: '100%', padding: '10px 12px', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)' }}
            />
          </div>

          <div style={{ marginBottom: '16px' }}>
            <label style={{ display: 'block', fontWeight: 600, marginBottom: '6px' }}>Description</label>
            <textarea
              name="description"
              value={formData.description}
              onChange={handleChange}
              required
              rows={3}
              className="eco-input"
              placeholder="Describe what might be included in this surprise food bag..."
              style={{ width: '100%', padding: '10px 12px', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)' }}
            />
          </div>

          <div style={{ marginBottom: '24px' }}>
            <label style={{ display: 'block', fontWeight: 600, marginBottom: '6px' }}>Photo (Optional)</label>
            <input
              type="file"
              accept="image/*"
              onChange={handleFileChange}
              className="eco-input"
              style={{ width: '100%', padding: '8px 12px', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)' }}
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="eco-btn eco-btn-primary"
            style={{ width: '100%', justifyContent: 'center', padding: '12px', fontSize: '15px' }}
          >
            {loading ? 'Saving...' : isEdit ? 'Update Package' : 'Publish Package'}
          </button>
        </form>
      </div>
    </div>
  );
}

