import { useContext } from "react";
import { authContext } from "../contexts/authContext";
import { Navigate } from "react-router-dom";

export default function Private(props){

    const loggedData = useContext(authContext);
    const hasToken = typeof loggedData.loggedUser?.token === "string"
        && loggedData.loggedUser.token.length > 0;

    // Route unauthenticated visitors to the login page before rendering private content.
    return(

        hasToken?
        <props.Compontent/>
        :
        <Navigate to="/login" replace />
    )
}