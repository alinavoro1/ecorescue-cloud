import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useDialog } from '../context/DialogContext';
import NotificationCenter from './NotificationCenter';

export default function Navbar() {
  const { user, isAuthenticated, isAdmin, isBusiness, isConsumer, logout } = useAuth();
  const { showConfirm } = useDialog();
  const navigate = useNavigate();

  const handleLogout = async (e) => {
    e.preventDefault();
    const confirmed = await showConfirm({
      title: 'Log out',
      message: 'Are you sure you want to log out?',
      confirmText: 'Log out',
      cancelText: 'Stay logged in',
      variant: 'warning',
    });
    if (confirmed) {
      logout();
      navigate('/login', { replace: true });
    }
  };

  const getHomePath = () => {
    if (!isAuthenticated) return '/login';
    if (isAdmin) return '/';
    if (isBusiness && user?.business?.id) return `/businesses/${user.business.id}`;
    return '/packages';
  };

  return (
    <>
      <header className="eco-navbar">
        <div className="eco-navbar-inner">
          <Link to={getHomePath()} className="eco-brand">
            🌿 EcoRescue <span className="brand-dot"></span>
          </Link>

          {isAuthenticated && (
            <a
              href="#logout"
              onClick={handleLogout}
              className="mobile-logout-btn"
              title="Logout"
            >
              <i className="bi bi-box-arrow-right"></i> Logout
            </a>
          )}

          <nav>
            <ul className="eco-nav" id="eco-nav">
              {isAuthenticated ? (
                <>
                  {isAdmin && (
                    <>
                      <li>
                        <Link to="/"><i className="bi bi-house nav-icon"></i> Home</Link>
                      </li>
                      <li>
                        <Link to="/businesses"><i className="bi bi-building nav-icon"></i> Businesses</Link>
                      </li>
                      <li>
                        <Link to="/business-types"><i className="bi bi-tags nav-icon"></i> Types</Link>
                      </li>
                      <li>
                        <Link to="/consumers"><i className="bi bi-people nav-icon"></i> Consumers</Link>
                      </li>
                      <li>
                        <Link to="/categories"><i className="bi bi-grid-3x3-gap nav-icon"></i> Categories</Link>
                      </li>
                      <li>
                        <Link to="/packages"><i className="bi bi-box-seam nav-icon"></i> Packages</Link>
                      </li>
                      <li>
                        <Link to="/orders"><i className="bi bi-receipt nav-icon"></i> Orders</Link>
                      </li>
                      <li>
                        <Link to="/impact"><i className="bi bi-globe-americas nav-icon"></i> Impact</Link>
                      </li>
                      <li>
                        <Link to="/profile"><i className="bi bi-person-circle nav-icon"></i> My Account</Link>
                      </li>
                    </>
                  )}

                  {isBusiness && user?.business && (
                    <>
                      <li>
                        <Link to={`/businesses/${user.business.id}/dashboard`}><i className="bi bi-speedometer2 nav-icon"></i> Dashboard</Link>
                      </li>
                      <li>
                        <Link to="/packages"><i className="bi bi-box-seam nav-icon"></i> Packages</Link>
                      </li>
                      <li>
                        <Link to="/orders"><i className="bi bi-receipt nav-icon"></i> Orders</Link>
                      </li>
                      <li>
                        <Link to="/impact"><i className="bi bi-globe-americas nav-icon"></i> Impact</Link>
                      </li>
                      <li>
                        <Link to={`/businesses/${user.business.id}`}><i className="bi bi-shop nav-icon"></i> Store Profile</Link>
                      </li>
                      <li>
                        <Link to="/profile"><i className="bi bi-person-circle nav-icon"></i> My Account</Link>
                      </li>
                    </>
                  )}

                  {isConsumer && (
                    <>
                      <li>
                        <Link to="/packages"><i className="bi bi-house nav-icon"></i> Home</Link>
                      </li>
                      <li>
                        <Link to="/orders"><i className="bi bi-receipt nav-icon"></i> My Orders</Link>
                      </li>
                      <li>
                        <Link to="/impact"><i className="bi bi-globe-americas nav-icon"></i> Impact</Link>
                      </li>
                      <li>
                        <Link to="/profile"><i className="bi bi-person-circle nav-icon"></i> My Account</Link>
                      </li>
                    </>
                  )}

                  <li style={{ display: 'flex', alignItems: 'center' }}>
                    <NotificationCenter />
                  </li>

                  <li className="nav-logout">
                    <a href="#logout" onClick={handleLogout}>
                      <i className="bi bi-box-arrow-right nav-icon"></i> Logout
                    </a>
                  </li>
                </>
              ) : (
                <>
                  <li>
                    <Link to="/packages"><i className="bi bi-box-seam nav-icon"></i> Packages</Link>
                  </li>
                  <li>
                    <Link to="/impact"><i className="bi bi-globe-americas nav-icon"></i> Environmental Impact</Link>
                  </li>
                  <li>
                    <Link to="/login"><i className="bi bi-key nav-icon"></i> Login</Link>
                  </li>
                  <li>
                    <Link to="/register"><i className="bi bi-person-plus nav-icon"></i> Register</Link>
                  </li>
                </>
              )}
            </ul>
          </nav>
        </div>
      </header>

      {/* Mobile Bottom Navigation */}
      {isAuthenticated ? (
        <nav className="eco-bottom-nav">
          <div className="eco-bottom-nav-inner">
            {isAdmin && (
              <>
                <Link to="/businesses">
                  <div className="icon-bubble"><i className="bi bi-building"></i></div>
                  <span className="nav-text">Businesses</span>
                </Link>
                <Link to="/packages">
                  <div className="icon-bubble"><i className="bi bi-box-seam"></i></div>
                  <span className="nav-text">Packages</span>
                </Link>
                <Link to="/" className="nav-home-center">
                  <div className="icon-bubble"><i className="bi bi-house"></i></div>
                  <span className="nav-text">Home</span>
                </Link>
                <Link to="/orders">
                  <div className="icon-bubble"><i className="bi bi-receipt"></i></div>
                  <span className="nav-text">Orders</span>
                </Link>
                <Link to="/profile">
                  <div className="icon-bubble"><i className="bi bi-person-circle"></i></div>
                  <span className="nav-text">Profile</span>
                </Link>
              </>
            )}

            {isBusiness && user?.business && (
              <>
                <Link to="/packages">
                  <div className="icon-bubble"><i className="bi bi-box-seam"></i></div>
                  <span className="nav-text">Packages</span>
                </Link>
                <Link to={`/businesses/${user.business.id}`} className="nav-home-center">
                  <div className="icon-bubble"><i className="bi bi-house"></i></div>
                  <span className="nav-text">Home</span>
                </Link>
                <Link to="/orders">
                  <div className="icon-bubble"><i className="bi bi-receipt"></i></div>
                  <span className="nav-text">Orders</span>
                </Link>
              </>
            )}

            {isConsumer && (
              <>
                <Link to="/orders">
                  <div className="icon-bubble"><i className="bi bi-receipt"></i></div>
                  <span className="nav-text">Orders</span>
                </Link>
                <Link to="/packages" className="nav-home-center">
                  <div className="icon-bubble"><i className="bi bi-house"></i></div>
                  <span className="nav-text">Home</span>
                </Link>
                <Link to="/profile">
                  <div className="icon-bubble"><i className="bi bi-person-circle"></i></div>
                  <span className="nav-text">Profile</span>
                </Link>
              </>
            )}
          </div>
        </nav>
      ) : (
        <nav className="eco-bottom-nav">
          <div className="eco-bottom-nav-inner">
            <Link to="/login">
              <div className="icon-bubble"><i className="bi bi-key"></i></div>
              <span className="nav-text">Login</span>
            </Link>
            <Link to="/register">
              <div className="icon-bubble"><i className="bi bi-person-plus"></i></div>
              <span className="nav-text">Register</span>
            </Link>
          </div>
        </nav>
      )}
    </>
  );
}
