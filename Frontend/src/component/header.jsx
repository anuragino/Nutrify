import { Link, NavLink, useLocation } from "react-router-dom";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
    faBookOpen,
    faCalendarDays,
    faCircleUser,
    faDroplet,
    faHouse,
    faPlus,
    faBullseye
} from "@fortawesome/free-solid-svg-icons";
import "./css/header.css";

const navigationItems = [
    { to: "/home", label: "Home", icon: faHouse },
    { to: "/track", label: "Add", icon: faPlus },
    { to: "/water", label: "Water", icon: faDroplet },
    { to: "/diet", label: "History", icon: faCalendarDays },
    { to: "/read", label: "Learn", icon: faBookOpen },
    { to: "/profile", label: "Profile", icon: faCircleUser },
    { to: "/plan", label: "Plan", icon: faBullseye }
];

export default function Header() {
    const location = useLocation();

    return (
        <nav className="nav" aria-label="Main navigation">
            <Link className="logo-link" to="/home" aria-label="Nutrify home">
                <img className="logo-pic" src="/Nutrify.png" alt="Nutrify" />
            </Link>
            <ul className="nav-ul">
                {navigationItems.map(({ to, label, icon }) => (
                    <li className="nav-link" key={to}>
                        <NavLink
                            to={to}
                            className={({ isActive }) => (
                                isActive || (to === "/home" && location.pathname === "/")
                                    ? "nav-color active"
                                    : "nav-color"
                            )}
                        >
                            <FontAwesomeIcon className="nav-icon" icon={icon} aria-hidden="true" />
                            <span className="nav-text">{label}</span>
                        </NavLink>
                    </li>
                ))}
            </ul>
        </nav>
    );
}
