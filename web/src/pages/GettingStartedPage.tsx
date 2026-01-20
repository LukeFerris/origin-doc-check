import { Link } from 'react-router-dom';
import Header from '../components/Header';
import Footer from '../components/Footer';
import './GettingStartedPage.css';

function GettingStartedPage() {
  return (
    <div className="getting-started-page">
      <Header />
      <main className="getting-started-content">
        <div className="container">
          <div className="getting-started-header">
            <h1>Getting Started with doc-check</h1>
            <p>
              Follow these steps to integrate doc-check into your workflow and ensure
              your documentation stays in sync with your code.
            </p>
          </div>

          <div className="steps-guide">
            <section className="guide-section">
              <h2>1. Installation</h2>
              <p>Choose your preferred installation method:</p>

              <h3>Via Homebrew (macOS/Linux)</h3>
              <div className="code-block">
                <code>
                  brew tap yourusername/doc-check{'\n'}
                  brew install doc-check
                </code>
              </div>

              <h3>Via npm</h3>
              <div className="code-block">
                <code>npm install -g doc-check</code>
              </div>

              <h3>From GitHub Releases</h3>
              <p>
                Download the binary for your platform from{' '}
                <a
                  href="https://github.com/yourusername/doc-check/releases"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Releases
                </a>
                .
              </p>
            </section>

            <section className="guide-section">
              <h2>2. Configure API Key</h2>
              <p>
                doc-check supports multiple LLM providers. Set up your preferred provider's API key:
              </p>

              <h3>Google Gemini (Default)</h3>
              <div className="code-block">
                <code>export GOOGLE_API_KEY=your-key</code>
              </div>

              <h3>Anthropic Claude</h3>
              <div className="code-block">
                <code>export ANTHROPIC_API_KEY=your-key</code>
              </div>

              <h3>OpenAI GPT</h3>
              <div className="code-block">
                <code>export OPENAI_API_KEY=your-key</code>
              </div>
            </section>

            <section className="guide-section">
              <h2>3. Basic Usage</h2>
              <p>Run doc-check in your repository:</p>
              <div className="code-block">
                <code>
                  # Run with default settings (Google Gemini){'\n'}
                  doc-check{'\n'}
                  {'\n'}
                  # Use Claude{'\n'}
                  doc-check --model claude-haiku-4-5{'\n'}
                  {'\n'}
                  # Use GPT{'\n'}
                  doc-check --model gpt-5.2{'\n'}
                  {'\n'}
                  # With options{'\n'}
                  doc-check --docs-root docs/ --output json --verbose
                </code>
              </div>
            </section>

            <section className="guide-section">
              <h2>4. Git Hook Integration</h2>
              <p>
                For automatic validation on every commit, set up a commit-msg hook.
                Create <code>.husky/commit-msg</code>:
              </p>
              <div className="code-block">
                <code>
                  #!/bin/sh{'\n'}
                  doc-check --commit-msg-file "$1"
                </code>
              </div>

              <p>For graceful fallback when doc-check isn't installed:</p>
              <div className="code-block">
                <code>
                  #!/bin/bash{'\n'}
                  if command -v doc-check &amp;&gt; /dev/null; then{'\n'}
                  {'    '}doc-check --commit-msg-file "$1"{'\n'}
                  else{'\n'}
                  {'    '}echo "Warning: doc-check not installed, skipping documentation validation"{'\n'}
                  {'    '}exit 0{'\n'}
                  fi
                </code>
              </div>
            </section>

            <section className="guide-section">
              <h2>5. Available Options</h2>
              <div className="options-table">
                <table>
                  <thead>
                    <tr>
                      <th>Option</th>
                      <th>Description</th>
                      <th>Default</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td><code>-m, --model &lt;model&gt;</code></td>
                      <td>LLM model to use</td>
                      <td><code>gemini-3-flash</code></td>
                    </tr>
                    <tr>
                      <td><code>-d, --docs-root &lt;path&gt;</code></td>
                      <td>Documentation directory</td>
                      <td><code>documentation/</code></td>
                    </tr>
                    <tr>
                      <td><code>-b, --max-batch-size &lt;n&gt;</code></td>
                      <td>Max docs per scout batch</td>
                      <td><code>30</code></td>
                    </tr>
                    <tr>
                      <td><code>-o, --output &lt;format&gt;</code></td>
                      <td>Output format: text, json</td>
                      <td><code>text</code></td>
                    </tr>
                    <tr>
                      <td><code>-t, --timeout &lt;ms&gt;</code></td>
                      <td>Timeout in milliseconds</td>
                      <td><code>120000</code></td>
                    </tr>
                    <tr>
                      <td><code>-v, --verbose</code></td>
                      <td>Enable verbose output</td>
                      <td>-</td>
                    </tr>
                    <tr>
                      <td><code>--dry-run</code></td>
                      <td>Show what would be analyzed</td>
                      <td>-</td>
                    </tr>
                    <tr>
                      <td><code>--debug</code></td>
                      <td>Enable debug logging</td>
                      <td>-</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </section>

            <section className="guide-section">
              <h2>6. Exit Codes</h2>
              <div className="options-table">
                <table>
                  <thead>
                    <tr>
                      <th>Code</th>
                      <th>Meaning</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td><code>0</code></td>
                      <td>PASS - documentation is complete</td>
                    </tr>
                    <tr>
                      <td><code>1</code></td>
                      <td>FAIL - documentation changes required</td>
                    </tr>
                    <tr>
                      <td><code>2</code></td>
                      <td>ERROR - system/config/API failure</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </section>

            <section className="guide-section">
              <h2>Supported Models</h2>
              <div className="models-grid">
                <div className="model-group">
                  <h3>Google Gemini</h3>
                  <ul>
                    <li><code>gemini-3-flash</code> - Fast and capable (default)</li>
                    <li><code>gemini-3-pro</code> - Pro tier with enhanced reasoning</li>
                    <li><code>gemini-2.0-flash</code> - Previous generation</li>
                  </ul>
                </div>
                <div className="model-group">
                  <h3>Anthropic Claude</h3>
                  <ul>
                    <li><code>claude-opus-4-5</code> - Most capable</li>
                    <li><code>claude-sonnet-4-5</code> - Balanced</li>
                    <li><code>claude-haiku-4-5</code> - Fast and efficient</li>
                  </ul>
                </div>
                <div className="model-group">
                  <h3>OpenAI GPT</h3>
                  <ul>
                    <li><code>gpt-5.2</code> - Latest flagship</li>
                    <li><code>gpt-5.1</code> - Previous flagship</li>
                    <li><code>gpt-5-mini</code> - Smaller variant</li>
                    <li><code>gpt-4.1</code> - GPT-4.1 family</li>
                  </ul>
                </div>
              </div>
            </section>
          </div>

          <div className="getting-started-cta">
            <h2>Need help?</h2>
            <p>
              Check out our{' '}
              <a
                href="https://github.com/yourusername/doc-check"
                target="_blank"
                rel="noopener noreferrer"
              >
                GitHub repository
              </a>{' '}
              for more detailed documentation and examples.
            </p>
            <Link to="/dashboard" className="btn btn-primary">
              Go to Dashboard
            </Link>
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}

export default GettingStartedPage;
