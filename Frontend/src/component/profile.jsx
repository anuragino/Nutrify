import { useContext, useState } from "react";
import { authContext } from "../contexts/authContext";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
    faArrowUpFromBracket,
    faChevronRight,
    faCircleCheck,
    faFileLines,
    faHouse,
    faRightFromBracket
} from "@fortawesome/free-solid-svg-icons";
import Header from "./header";
import "./css/profile.css";
import { useNavigate } from "react-router-dom";
import API_BASE_URL from "../api";
import Avatar from "./Avatar";
import { AVATAR_OPTIONS } from "../utils/avatars";

export const Profile = () => {
    const loggedData = useContext(authContext);

    const { name, profileImageUrl, avatarId = "leaf" } = loggedData.loggedUser;
    const [pictureSaving, setPictureSaving] = useState(false);
    const [pictureMessage, setPictureMessage] = useState("");
    const [pictureError, setPictureError] = useState("");

    function updateProfilePicture(data) {
        const updatedUser = { ...loggedData.loggedUser, ...data };
        localStorage.setItem("nutrify-user", JSON.stringify(updatedUser));
        loggedData.setLoggedUser(updatedUser);
    }

    async function chooseAvatar(nextAvatarId) {
        setPictureSaving(true);
        setPictureMessage("");
        setPictureError("");

        try {
            const response = await fetch(`${API_BASE_URL}/profile/avatar`, {
                method:"PUT",
                body:JSON.stringify({avatarId:nextAvatarId}),
                headers:{
                    Authorization:`Bearer ${loggedData.loggedUser.token}`,
                    "Content-Type":"application/json"
                }
            });
            const data = await response.json();
            if (!response.ok) {
                throw new Error(data.message || "Could not update your avatar.");
            }

            updateProfilePicture(data);
            setPictureMessage("Profile picture updated.");
        } catch (error) {
            setPictureError(error instanceof Error ? error.message : "Could not update your avatar.");
        } finally {
            setPictureSaving(false);
        }
    }

    async function uploadProfilePicture(event) {
        const input = event.currentTarget;
        const file = input.files?.[0];
        if (!file) return;

        setPictureMessage("");
        setPictureError("");
        if (!["image/jpeg","image/png","image/webp"].includes(file.type)) {
            setPictureError("Choose a JPEG, PNG, or WebP image.");
            input.value = "";
            return;
        }
        if (file.size > 5 * 1024 * 1024) {
            setPictureError("Profile pictures must be 5 MB or smaller.");
            input.value = "";
            return;
        }

        setPictureSaving(true);
        try {
            const formData = new FormData();
            formData.append("avatar", file);
            const response = await fetch(`${API_BASE_URL}/profile/avatar/upload`, {
                method:"POST",
                body:formData,
                headers:{
                    Authorization:`Bearer ${loggedData.loggedUser.token}`
                }
            });
            const data = await response.json();
            if (!response.ok) {
                throw new Error(data.message || "Could not upload your profile picture.");
            }

            updateProfilePicture(data);
            setPictureMessage("Profile picture updated.");
        } catch (error) {
            setPictureError(error instanceof Error ? error.message : "Could not upload your profile picture.");
        } finally {
            setPictureSaving(false);
            input.value = "";
        }
    }

    function logout(){
        localStorage.removeItem("nutrify-user");
        loggedData.setLoggedUser(null);
        navigate("/login");
    } 

    const navigate = useNavigate();

    return (
        <div className="profile-container container">
            <main className="profile-content">
                <header className="profile-page-heading">
                    <div>
                        <p className="profile-eyebrow">YOUR ACCOUNT</p>
                        <h1>Profile</h1>
                        <p className="profile-page-description">
                            Make your Nutrify space feel like yours.
                        </p>
                    </div>
                    <span className="profile-heading-badge">
                        <FontAwesomeIcon icon={faCircleCheck} aria-hidden="true" />
                        Personal space
                    </span>
                </header>

                <div className="profile-overview-grid">
                    <section className="profile-summary-card" aria-label="Your profile summary">
                        <p className="profile-card-eyebrow">PROFILE</p>
                        <div className="profile-summary-identity">
                            <span className="profile-main-avatar">
                                <Avatar
                                    className="profile-main-avatar-image"
                                    name={name}
                                    profileImageUrl={profileImageUrl}
                                    avatarId={avatarId}
                                />
                            </span>
                            <div className="profile-summary-copy">
                                <h2>{name}</h2>
                                <p>Your healthy habits, all in one place.</p>
                            </div>
                        </div>
                        <div className="profile-summary-note">
                            <FontAwesomeIcon icon={faCircleCheck} aria-hidden="true" />
                            <span>Every small step counts. Keep going!</span>
                        </div>
                    </section>

                    <section
                        className="profile-picture-editor"
                        aria-labelledby="profile-picture-title"
                        aria-busy={pictureSaving}
                    >
                        <div className="profile-section-heading">
                            <div>
                                <p className="profile-card-eyebrow">MAKE IT YOURS</p>
                                <h2 id="profile-picture-title">Profile photo</h2>
                                <p>Pick a friendly avatar or add your own photo.</p>
                            </div>
                        </div>

                        <div className="profile-avatar-options">
                            {AVATAR_OPTIONS.map((avatar) => {
                                const selected = !profileImageUrl && avatarId === avatar.id;
                                return (
                                    <button
                                        key={avatar.id}
                                        type="button"
                                        className="profile-avatar-choice"
                                        aria-label={`Choose ${avatar.label} avatar`}
                                        aria-pressed={selected}
                                        disabled={pictureSaving}
                                        onClick={() => chooseAvatar(avatar.id)}
                                    >
                                        <Avatar
                                            className="profile-avatar-preview"
                                            name={avatar.label}
                                            avatarId={avatar.id}
                                        />
                                        <span>{avatar.label}</span>
                                    </button>
                                );
                            })}
                        </div>

                        <label
                            className={`profile-upload${pictureSaving ? " is-disabled" : ""}`}
                            htmlFor="profile-picture-upload"
                        >
                            <span className="profile-upload-icon">
                                <FontAwesomeIcon icon={faArrowUpFromBracket} aria-hidden="true" />
                            </span>
                            <span className="profile-upload-copy">
                                <strong>Upload your own photo</strong>
                                <span>JPEG, PNG, or WebP · Up to 5 MB</span>
                            </span>
                            <FontAwesomeIcon
                                className="profile-upload-arrow"
                                icon={faChevronRight}
                                aria-hidden="true"
                            />
                            <input
                                id="profile-picture-upload"
                                className="profile-upload-input"
                                type="file"
                                accept="image/jpeg,image/png,image/webp"
                                disabled={pictureSaving}
                                onChange={uploadProfilePicture}
                            />
                        </label>

                        {pictureMessage && (
                            <p className="profile-picture-message" role="status">{pictureMessage}</p>
                        )}
                        {pictureError && (
                            <p className="profile-picture-error" role="alert">{pictureError}</p>
                        )}
                    </section>
                </div>

                <section className="profile-account-section" aria-labelledby="profile-account-title">
                    <div className="profile-section-heading">
                        <div>
                            <p className="profile-card-eyebrow">QUICK LINKS</p>
                            <h2 id="profile-account-title">Account shortcuts</h2>
                        </div>
                    </div>
                    <div className="profile-action-list">
                        <button
                            className="profile-action"
                            type="button"
                            onClick={() => navigate("/home")}
                        >
                            <span className="profile-action-icon">
                                <FontAwesomeIcon icon={faHouse} aria-hidden="true" />
                            </span>
                            <span className="profile-action-copy">
                                <strong>Go to dashboard</strong>
                                <span>See your nutrition progress</span>
                            </span>
                            <FontAwesomeIcon
                                className="profile-action-arrow"
                                icon={faChevronRight}
                                aria-hidden="true"
                            />
                        </button>
                        <a
                            className="profile-action"
                            href="https://github.com/anuragino/Nutrify"
                            target="_blank"
                            rel="noreferrer"
                        >
                            <span className="profile-action-icon">
                                <FontAwesomeIcon icon={faFileLines} aria-hidden="true" />
                            </span>
                            <span className="profile-action-copy">
                                <strong>Project repository</strong>
                                <span>Explore Nutrify on GitHub</span>
                            </span>
                            <FontAwesomeIcon
                                className="profile-action-arrow"
                                icon={faChevronRight}
                                aria-hidden="true"
                            />
                        </a>
                        <button
                            className="profile-action profile-action-logout"
                            type="button"
                            onClick={logout}
                        >
                            <span className="profile-action-icon">
                                <FontAwesomeIcon icon={faRightFromBracket} aria-hidden="true" />
                            </span>
                            <span className="profile-action-copy">
                                <strong>Log out</strong>
                                <span>Sign out of your account</span>
                            </span>
                            <FontAwesomeIcon
                                className="profile-action-arrow"
                                icon={faChevronRight}
                                aria-hidden="true"
                            />
                        </button>
                    </div>
                </section>
            </main>
            <Header />
        </div>
    );
};
