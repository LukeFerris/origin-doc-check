import { Link } from 'react-router-dom';
import Header from '../components/Header';
import VideoHero from '../components/VideoHero';
import Features from '../components/Features';
import HowItWorks from '../components/HowItWorks';
import Footer from '../components/Footer';
import './LandingPage.css';

function LandingPage() {
  return (
    <div className="landing-page">
      <Header />
      <main>
        <VideoHero />
        <Features />
        <HowItWorks />
        <section className="cta-section">
          <div className="container">
            <div className="cta-content">
              <h2>Ready to keep your docs in sync?</h2>
              <p>Start validating your documentation changes with AI-powered analysis.</p>
              <div className="cta-buttons">
                <Link to="/signup" className="btn btn-primary btn-large">
                  Get Started Free
                </Link>
                <a
                  href="https://github.com/yourusername/doc-check"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn-secondary btn-large"
                >
                  View on GitHub
                </a>
              </div>
            </div>
          </div>
        </section>
      </main>
      <Footer />
    </div>
  );
}

export default LandingPage;
