import '../styles/cardMockup.css';

export const CardMockup = () => {
  return (
    <div className="hero-visual">
      <div className="card-mockup">
        <div className="card-chip" />
        <div className="card-number">**** **** **** 1234</div>
        <div className="card-name">STUDENT NAME</div>
        <div className="card-validity">
          <div>VALID</div>
          <div>12/28</div>
        </div>
      </div>
    </div>
  );
};