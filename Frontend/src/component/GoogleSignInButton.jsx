import { useCallback, useEffect, useRef, useState } from "react";
import PropTypes from "prop-types";

const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID;

export default function GoogleSignInButton({onCredential}) {
    const buttonRef = useRef(null);
    const [loadError,setLoadError] = useState(false);

    const handleCredential = useCallback(({credential}) => {
        if (credential) void onCredential(credential);
    }, [onCredential]);

    // Reuse Google's script when present and ignore late load events after unmount.
    useEffect(() => {
        if (!GOOGLE_CLIENT_ID) return undefined;

        let active = true;
        const scriptUrl = "https://accounts.google.com/gsi/client";
        let script = document.querySelector(`script[src="${scriptUrl}"]`);
        const renderButton = () => {
            if (!active || !buttonRef.current || !window.google?.accounts?.id) return;

            window.google.accounts.id.initialize({
                client_id:GOOGLE_CLIENT_ID,
                callback:handleCredential
            });
            buttonRef.current.innerHTML = "";
            window.google.accounts.id.renderButton(buttonRef.current,{
                theme:"outline",
                size:"large",
                text:"continue_with",
                shape:"rectangular",
                width:280
            });
        };
        const handleScriptError = () => setLoadError(true);

        if (window.google?.accounts?.id) {
            renderButton();
        } else {
            if (!script) {
                script = document.createElement("script");
                script.src = scriptUrl;
                script.async = true;
                script.defer = true;
            }
            script.addEventListener("load",renderButton);
            script.addEventListener("error",handleScriptError);
            if (!script.isConnected) document.head.appendChild(script);
        }

        return () => {
            active = false;
            script?.removeEventListener("load",renderButton);
            script?.removeEventListener("error",handleScriptError);
        };
    }, [handleCredential]);

    return (
        <div>
            {GOOGLE_CLIENT_ID
                ? <div className="auth-google-button" ref={buttonRef} />
                : <p className="auth-configuration-message">Google sign-in is not configured.</p>}
            {loadError && <p className="auth-configuration-message">Google sign-in could not load. Please try again later.</p>}
        </div>
    );
}

GoogleSignInButton.propTypes = {
    onCredential:PropTypes.func.isRequired
};
