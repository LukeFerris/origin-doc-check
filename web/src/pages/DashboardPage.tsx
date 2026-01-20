import { useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { isAuthenticated, getUser, signOut } from '../services/auth';
import './DashboardPage.css';

function DashboardPage() {
  const navigate = useNavigate();
  const user = getUser();

  useEffect(() => {
    if (!isAuthenticated()) {
      navigate('/signup');
    }
  }, [navigate]);

  const handleSignOut = () => {
    signOut();
    navigate('/');
  };

  if (!user) {
    return null;
  }

  return (
    <div className="dashboard-page">
      <header className="dashboard-header">
        <div className="container">
          <div className="dashboard-nav">
            <Link to="/" className="logo">
              <svg
                width="28"
                height="28"
                viewBox="0 0 32 32"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
              >
                <rect width="32" height="32" rx="8" fill="url(#gradient-dash)" />
                <path
                  d="M10 12h12M10 16h8M10 20h10"
                  stroke="white"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
                <circle cx="24" cy="22" r="4" fill="#22c55e" />
                <path d="M22.5 22l1 1 2-2" stroke="white" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                <defs>
                  <linearGradient id="gradient-dash" x1="0" y1="0" x2="32" y2="32" gradientUnits="userSpaceOnUse">
                    <stop stopColor="#6366f1" />
                    <stop offset="1" stopColor="#4f46e5" />
                  </linearGradient>
                </defs>
              </svg>
              <span>doc-check</span>
            </Link>
            <div className="user-menu">
              <span className="user-email">{user.email}</span>
              <button className="btn btn-secondary" onClick={handleSignOut}>
                Sign out
              </button>
            </div>
          </div>
        </div>
      </header>

      <main className="dashboard-content">
        <div className="container">
          <div className="welcome-section">
            <h1>Welcome to doc-check</h1>
            <p>Your account is set up and ready to go.</p>
          </div>

          <div className="dashboard-cards">
            <div className="dashboard-card">
              <div className="card-icon">
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z" />
                  <polyline points="14 2 14 8 20 8" />
                </svg>
              </div>
              <h3>Getting Started Guide</h3>
              <p>Learn how to install and configure doc-check for your projects.</p>
              <Link to="/getting-started" className="btn btn-primary">
                View Guide
              </Link>
            </div>

            <div className="dashboard-card">
              <div className="card-icon">
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="12" cy="12" r="3" />
                  <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z" />
                </svg>
              </div>
              <h3>API Keys</h3>
              <p>Configure your LLM provider API keys for doc-check validation.</p>
              <button className="btn btn-secondary" disabled>
                Coming Soon
              </button>
            </div>

            <div className="dashboard-card">
              <div className="card-icon">
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                  <polyline points="7 10 12 15 17 10" />
                  <line x1="12" y1="15" x2="12" y2="3" />
                </svg>
              </div>
              <h3>Download CLI</h3>
              <p>Get the doc-check CLI for your operating system.</p>
              <a
                href="https://github.com/yourusername/doc-check/releases"
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-secondary"
              >
                Download
              </a>
            </div>
          </div>

          <div className="quick-start-section">
            <h2>Quick Start</h2>
            <div className="code-block">
              <code>
                # Install via npm{'\n'}
                npm install -g doc-check{'\n'}
                {'\n'}
                # Set your API key{'\n'}
                export GOOGLE_API_KEY=your-key{'\n'}
                {'\n'}
                # Run in your repo{'\n'}
                doc-check
              </code>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}

export default DashboardPage;
