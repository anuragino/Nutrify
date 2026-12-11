import { NavLink } from "react-router-dom";
import{ FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faUser ,faHouse,faBookOpen,faPlus,faDroplet } from "@fortawesome/free-solid-svg-icons";
import "./css/header.css"


export default function Header(){
    return (
        <div className="nav">
            <img className="logo-pic" src="/Nutrify.png" alt="logo-pic" />
            
            <ul className="nav-ul" >
                    <li className="nav-link">
                        <NavLink to="/home" className={"nav-color"}>
                            <FontAwesomeIcon className="nav-icon" icon={faHouse} />
                            <span className="nav-text">Home</span>
                        </NavLink>


                    </li>

                    <li className="nav-link">
                        <NavLink to="/track" className={"nav-color"}>
                            <FontAwesomeIcon className="nav-icon" icon={faPlus} />   
                            <span className="nav-text">Add</span>
                        </NavLink>

                    </li>

                    <li className="nav-link">
                        <NavLink to="/water" className={"nav-color"} aria-label="Water">
                            <FontAwesomeIcon className="nav-icon" icon={faDroplet} />
                            <span className="nav-text">Water</span>
                        </NavLink>
                    </li>

                    <li className="nav-link">
                        <NavLink to="/read" className={"nav-color"} >
                            <FontAwesomeIcon className="nav-icon" icon={faBookOpen} />
                            <span className="nav-text">Blogs</span>

                        </NavLink>

                    </li> 

                    <li className="nav-link">
                        <NavLink to="/diet" className={"nav-color"} >
                            <FontAwesomeIcon className="nav-icon" icon={faUser} />
                            <span className="nav-text">User</span>

                        </NavLink>

                    </li> 
                    
            </ul>
        </div>

    )
}