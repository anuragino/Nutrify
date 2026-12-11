import { Link } from "react-router-dom";
import "./css/footer.css";

export default function Footer() {
    return (
        <footer className="site-footer">
            <div className="footer-brand">
                <Link to="/home" aria-label="Nutrify home">
                    <img src="/Nutrify.png" alt="Nutrify" className="footer-logo" />
                </Link>
                <p>Simple tools to track nutrition and build healthier everyday habits.</p>
            </div>
            <nav className="footer-nav" aria-label="Footer navigation">
                <Link to="/home">Home</Link>
                <Link to="/track">Add a meal</Link>
                <Link to="/water">Water</Link>
                <Link to="/diet">Food history</Link>
            </nav>
            <p className="footer-copyright">
                © {new Date().getFullYear()} Nutrify. Your wellness journey, one step at a time.
            </p>
        </footer>
    );
}
