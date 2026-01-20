import { Link } from 'react-router-dom';
import './VideoHero.css';

function VideoHero() {
  return (
    <section className="hero">
      <div className="hero-background">
        <div className="hero-gradient"></div>
      </div>
      <div className="container">
        <div className="hero-content">
          <h1 className="fade-in">
            AI-Powered Documentation
            <span className="highlight"> Validation</span>
          </h1>
          <p className="hero-subtitle fade-in delay-100">
            Keep your documentation in sync with your code. doc-check uses multi-role
            LLM reasoning to ensure documentation changes are never missed.
          </p>
          <div className="hero-buttons fade-in delay-200">
            <Link to="/signup" className="btn btn-primary btn-large">
              Get Started Free
            </Link>
            <a href="#how-it-works" className="btn btn-secondary btn-large">
              Learn More
            </a>
          </div>
        </div>
        <div className="hero-video-container fade-in delay-300">
          <div className="video-wrapper">
            {/* Video placeholder - replace src with actual demo video */}
            <video
              className="hero-video"
              autoPlay
              muted
              loop
              playsInline
              poster="/video-poster.jpg"
            >
              <source src="/demo.mp4" type="video/mp4" />
              {/* Fallback for browsers that don't support video */}
              <div className="video-fallback">
                <div className="terminal-demo">
                  <div className="terminal-header">
                    <span className="terminal-dot red"></span>
                    <span className="terminal-dot yellow"></span>
                    <span className="terminal-dot green"></span>
                    <span className="terminal-title">Terminal</span>
                  </div>
                  <div className="terminal-body">
                    <code>
                      <span className="prompt">$</span> doc-check
                      <br />
                      <span className="output">Scanning documentation...</span>
                      <br />
                      <span className="output">Running Scouts on 12 files...</span>
                      <br />
                      <span className="output">Factory analyzing new doc needs...</span>
                      <br />
                      <span className="output">Judge synthesizing verdict...</span>
                      <br />
                      <br />
                      <span className="success">PASS</span>
                      <span className="output"> - Documentation is complete</span>
                    </code>
                  </div>
                </div>
              </div>
            </video>
            {/* Terminal overlay shown when video fails to load */}
            <div className="terminal-demo video-fallback-overlay">
              <div className="terminal-header">
                <span className="terminal-dot red"></span>
                <span className="terminal-dot yellow"></span>
                <span className="terminal-dot green"></span>
                <span className="terminal-title">Terminal</span>
              </div>
              <div className="terminal-body">
                <code>
                  <span className="prompt">$</span> doc-check
                  <br />
                  <span className="output">Scanning documentation...</span>
                  <br />
                  <span className="output">Running Scouts on 12 files...</span>
                  <br />
                  <span className="output">Factory analyzing new doc needs...</span>
                  <br />
                  <span className="output">Judge synthesizing verdict...</span>
                  <br />
                  <br />
                  <span className="success">PASS</span>
                  <span className="output"> - Documentation is complete</span>
                </code>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

export default VideoHero;
