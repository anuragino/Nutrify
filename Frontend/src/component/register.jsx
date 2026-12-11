import { useCallback, useContext, useState } from "react"
import { Link, useNavigate } from "react-router-dom"
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faEye, faEyeSlash } from '@fortawesome/free-solid-svg-icons';
import { authContext } from "../contexts/authContext";
import API_BASE_URL from "../api";
import GoogleSignInButton from "./GoogleSignInButton";
import { postAuthRequest } from "../utils/auth";
import "./css/auth.css";

export default function Register(){
    const [userDetails,setUserDetails] = useState({
        name:"",
        email:"",
        password:"",
        age:""
    });
    const [passwordVisible,setPasswordVisible] = useState(false);
    const [otpMode,setOtpMode] = useState(false);
    const [otpSent,setOtpSent] = useState(false);
    const [otpCode,setOtpCode] = useState("");
    const [busy,setBusy] = useState(false);
    const [message,setMessage] = useState({type:"invisible-msg",text:""});
    const { setLoggedUser } = useContext(authContext);
    const navigate = useNavigate();

    function handleInput(event){
        setUserDetails((previous) => ({
            ...previous,
            [event.target.name]:event.target.value
        }));
    }

    const establishSession = useCallback((data) => {
        // Store the shared token response so protected routes recognize every signup method.
        localStorage.setItem("nutrify-user",JSON.stringify(data));
        setLoggedUser(data);
        navigate("/home");
    }, [setLoggedUser,navigate]);

    async function handleSubmit(event){
        event.preventDefault();
        setBusy(true);
        try {
            const response = await fetch(`${API_BASE_URL}/register`, {
                method:"POST",
                body:JSON.stringify(userDetails),
                headers:{"Content-Type":"application/json"}
            });
            const data = await response.json();
            if (!response.ok) {
                throw new Error(data.message || "Unable to register. Please try again.");
            }

            setMessage({type:"success",text:data.message});
            navigate("/login");
        } catch (error) {
            setMessage({
                type:"error",
                text:error instanceof Error ? error.message : "Unable to register. Please try again."
            });
        } finally {
            setBusy(false);
        }
    }

    async function requestEmailOtp(event){
        event?.preventDefault();
        setBusy(true);
        try {
            // The code is sent before account creation so the submitted email is verified first.
            const response = await fetch(`${API_BASE_URL}/auth/email-otp/register/request`, {
                method:"POST",
                body:JSON.stringify({email:userDetails.email}),
                headers:{"Content-Type":"application/json"}
            });
            const data = await response.json();
            if (!response.ok) {
                throw new Error(data.message || "Unable to request a verification code.");
            }
            setOtpSent(true);
            setMessage({type:"success",text:data.message});
        } catch (error) {
            setMessage({
                type:"error",
                text:error instanceof Error ? error.message : "Unable to request a verification code."
            });
        } finally {
            setBusy(false);
        }
    }

    async function verifyEmailOtp(event){
        event.preventDefault();
        setBusy(true);
        try {
            const data = await postAuthRequest("/auth/email-otp/register/verify", {
                name:userDetails.name,
                email:userDetails.email,
                age:userDetails.age,
                code:otpCode
            });
            establishSession(data);
        } catch (error) {
            setMessage({
                type:"error",
                text:error instanceof Error ? error.message : "Unable to verify your email."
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
                text:error instanceof Error ? error.message : "Unable to sign up with Google."
            });
        } finally {
            setBusy(false);
        }
    }, [establishSession]);

    function toggleOtpMode(){
        setOtpMode((current) => !current);
        setOtpSent(false);
        setOtpCode("");
        setMessage({type:"invisible-msg",text:""});
    }

    return(
        <section className="container full auth-page">
            <h1>Create your account</h1>
            <p className="auth-page-intro">Build simple habits and make every meal count.</p>
            <img src="/signup.png" alt="signup" className="log-img" />
            <div className="form auth-form">
                <form
                    className="auth-form-fields"
                    onSubmit={otpMode ? (otpSent ? verifyEmailOtp : requestEmailOtp) : handleSubmit}
                >
                    <input
                        type="text"
                        onChange={handleInput}
                        required
                        name="name"
                        className="inp"
                        aria-label="Full name"
                        placeholder="Enter Name"
                        value={userDetails.name}
                        autoComplete="name"
                    />
                    <input
                        type="email"
                        onChange={handleInput}
                        required
                        name="email"
                        className="inp"
                        aria-label="Email address"
                        placeholder="Enter Email"
                        value={userDetails.email}
                        autoComplete="email"
                    />

                    {!otpMode && (
                        <div className="password-input">
                            <input
                                name="password"
                                className="inp"
                                type={passwordVisible ? 'text' : 'password'}
                                aria-label="Password"
                                value={userDetails.password}
                                onChange={handleInput}
                                maxLength={16}
                                placeholder="Enter password"
                                autoComplete="new-password"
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

                    <input
                        type="number"
                        min={15}
                        max={100}
                        onChange={handleInput}
                        name="age"
                        className="inp"
                        aria-label="Age (optional)"
                        placeholder="Enter Age (optional)"
                        value={userDetails.age}
                    />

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
                                aria-label="Six-digit email verification code"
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
                        {busy
                            ? "Please wait..."
                            : otpMode
                                ? (otpSent ? "Verify email and sign up" : "Send verification code")
                                : "Register"}
                    </button>
                    <button type="button" className="auth-mode-toggle" onClick={toggleOtpMode}>
                        {otpMode ? "Use password instead" : "Sign up with email code"}
                    </button>
                </form>

                <div className="auth-divider"><span>or</span></div>
                <GoogleSignInButton onCredential={handleGoogleCredential} />

                <p>Already Registered? <Link className="link" to="/login">Login</Link></p>
                <p className={message.type} role="status" aria-live="polite">{message.text}</p>
            </div>
        </section>
    )
}
