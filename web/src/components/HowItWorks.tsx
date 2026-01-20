import './HowItWorks.css';

const steps = [
  {
    number: '01',
    title: 'Commit Message Analysis',
    description: 'doc-check reads your commit message to understand the intent and scope of your changes.',
    code: 'git commit -m "feat: Add user authentication with OAuth2"',
  },
  {
    number: '02',
    title: 'Scout Analysis',
    description: 'Scouts analyze each documentation file in parallel to determine if updates are needed.',
    code: 'Running Scouts on 12 files...',
  },
  {
    number: '03',
    title: 'Factory Speculation',
    description: 'Factory speculates on whether new documentation files should be created.',
    code: 'Factory analyzing new doc needs...',
  },
  {
    number: '04',
    title: 'Judge Verdict',
    description: 'The Judge synthesizes all findings and delivers an authoritative final verdict.',
    code: 'PASS - Documentation is complete',
  },
];

function HowItWorks() {
  return (
    <section id="how-it-works" className="how-it-works-section">
      <div className="container">
        <div className="how-it-works-header">
          <h2>How It Works</h2>
          <p>
            doc-check uses a three-role LLM system to ensure comprehensive documentation validation.
          </p>
        </div>
        <div className="steps-container">
          {steps.map((step, index) => (
            <div key={index} className="step">
              <div className="step-number">{step.number}</div>
              <div className="step-content">
                <h3>{step.title}</h3>
                <p>{step.description}</p>
                <div className="step-code">
                  <code>{step.code}</code>
                </div>
              </div>
              {index < steps.length - 1 && <div className="step-connector" />}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

export default HowItWorks;
