import { useContext } from "react";
import { authContext } from "../contexts/authContext";
import { Navigate } from "react-router-dom";

export default function Private(props){

    const loggedData = useContext(authContext);
    const hasToken = typeof loggedData.loggedUser?.token === "string"
        && loggedData.loggedUser.token.length > 0;

    return(

        hasToken?
        <props.Compontent/>
        :
        <Navigate to="/login" replace />
    )
}