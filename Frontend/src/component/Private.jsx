import { useContext } from "react";
import { authContext } from "../contexts/authContext";
import { Navigate } from "react-router-dom";

export default function Private(props){

    const loggedData = useContext(authContext);

    // Route unauthenticated visitors to the login page before rendering private content.
    return(

        loggedData.loggedUser!==null?
        <props.Compontent/>
        :
        <Navigate to="/login" />
    )
}