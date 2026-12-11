import { useCallback, useContext, useState } from "react"
import { Link, useNavigate } from "react-router-dom"
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faEye, faEyeSlash } from '@fortawesome/free-solid-svg-icons';
import { authContext } from "../contexts/authContext";
import API_BASE_URL from "../api";
import "./css/auth.css";
import GoogleSignInButton from "./GoogleSignInButton";
import { postAuthRequest } from "../utils/auth";

export default function Login(){
    const [passwordVisible, setPasswordVisible] = useState(false);
    const loggedData = useContext(authContext);
    const [userCred,setUserCred] = useState({
        email:"",
        password:""
    })
    const [otpCode,setOtpCode] = useState("");
    const [otpMode,setOtpMode] = useState(false);
    const [otpSent,setOtpSent] = useState(false);
    const [busy,setBusy] = useState(false);
    const [message,setMessage] = useState({type:"invisible-msg",text:""});
    const { setLoggedUser } = loggedData;

    function handleInput(event){ 
        setUserCred((prevState)=>{
            return {...prevState,[event.target.name]:event.target.value};
        }) 
    }

    const navigate = useNavigate();
    // Persist the token and update context together so all auth methods establish the same session.
    const establishSession = useCallback((data) => {
        localStorage.setItem("nutrify-user", JSON.stringify(data));
        setLoggedUser(data);
        navigate("/home");
    }, [setLoggedUser,navigate]);

    async function handleSubmit(event) {
        event.preventDefault();
        setBusy(true);
        try {
            const data = await postAuthRequest("/login",userCred);
            establishSession(data);
        } catch (error) {
            setMessage({
                type: "error",
                text: error instanceof Error ? error.message : "Unable to log in. Please try again."
            });
        } finally {
            setBusy(false);
        }
    }

    async function requestEmailOtp(event) {
        event?.preventDefault();
        setBusy(true);
        try {
            // The API intentionally uses a generic response for registered and unknown addresses.
            const response = await fetch(`${API_BASE_URL}/auth/email-otp/request`, {
                method:"POST",
                body:JSON.stringify({email:userCred.email}),
                headers:{"Content-Type":"application/json"}
            });
            const data = await response.json();
            if (!response.ok) {
                throw new Error(data.message || "Unable to request a sign-in code.");
            }
            setOtpSent(true);
            setMessage({type:"success",text:data.message});
        } catch (error) {
            setMessage({
                type:"error",
                text:error instanceof Error ? error.message : "Unable to request a sign-in code."
            });
        } finally {
            setBusy(false);
        }
    }

    async function verifyEmailOtp(event) {
        event.preventDefault();
        setBusy(true);
        try {
            const data = await postAuthRequest("/auth/email-otp/verify", {
                email:userCred.email,
                code:otpCode
            });
            establishSession(data);
        } catch (error) {
            setMessage({
                type:"error",
                text:error instanceof Error ? error.message : "Unable to verify the sign-in code."
            });
        } finally {
            setBusy(false);
        }
    }

    const handleGoogleCredential = useCallback(async (credential) => {
        setBusy(true);
        try {
            const data = await postAuthRequest("/auth/google",{credential});
            establishSession(data);
        } catch (error) {
            setMessage({
                type:"error",
                text:error instanceof Error ? error.message : "Unable to sign in with Google."
            });
        } finally {
            setBusy(false);
        }
    }, [establishSession]);

    function toggleOtpMode() {
        setOtpMode((current) => !current);
        setOtpSent(false);
        setOtpCode("");
        setMessage({type:"invisible-msg",text:""});
    }

    return(
        <section className="container full auth-page">
            <h1>Welcome back</h1>
            <p className="auth-page-intro">Sign in to pick up where your healthy habits left off.</p>
            <img src="/login.png" alt="login" className="log-img" />
            <div className="form auth-form">
                <form className="auth-form-fields" onSubmit={otpMode ? (otpSent ? verifyEmailOtp : requestEmailOtp) : handleSubmit}>
                    <input
                        type="email"
                        required
                        name="email"
                        className="inp"
                        aria-label="Email address"
                        onChange={handleInput}
                        placeholder="Enter Email"
                        value={userCred.email}
                        autoComplete="email"
                    />

                    {!otpMode && (
                        <div className="password-input">
                            <input
                                name="password"
                                className="inp"
                                type={passwordVisible ? 'text' : 'password'}
                                aria-label="Password"
                                onChange={handleInput}
                                maxLength={16}
                                placeholder="Enter password"
                                value={userCred.password}
                                autoComplete="current-password"
                                required
                            />
                            <button
                                type="button"
                                className="toggle-icon"
                                onClick={() => setPasswordVisible((visible) => !visible)}
                                aria-label={passwordVisible ? "Hide password" : "Show password"}
                            >
                                <FontAwesomeIcon icon={passwordVisible ? faEyeSlash : faEye} />
                            </button>
                        </div>
                    )}

                    {otpMode && otpSent && (
                        <>
                            <input
                                type="text"
                                className="inp"
                                value={otpCode}
                                onChange={(event) => setOtpCode(event.target.value.replace(/\D/g,"").slice(0,6))}
                                inputMode="numeric"
                                autoComplete="one-time-code"
                                pattern="[0-9]{6}"
                                placeholder="Enter 6-digit email code"
                                aria-label="Six-digit email sign-in code"
                                required
                            />
                            <button
                                type="button"
                                className="auth-mode-toggle"
                                onClick={() => requestEmailOtp()}
                                disabled={busy}
                            >
                                Resend code
                            </button>
                        </>
                    )}

                    <button className="btn log-b" disabled={busy}>
                        {busy ? "Please wait..." : otpMode ? (otpSent ? "Verify code" : "Send sign-in code") : "Login"}
                    </button>
                    <button type="button" className="auth-mode-toggle" onClick={toggleOtpMode}>
                        {otpMode ? "Use password instead" : "Sign in with email code"}
                    </button>
                </form>

                <div className="auth-divider"><span>or</span></div>
                <GoogleSignInButton onCredential={handleGoogleCredential} />

                <p>Not Registered? <Link className="link" to="/register"> Create a new Account</Link> </p>
                <p className={message.type} role="status" aria-live="polite">{message.text}</p>
            </div>
        </section>
    )
}