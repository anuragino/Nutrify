import { useEffect, useState } from "react";
import PropTypes from "prop-types";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { AVATAR_OPTIONS } from "../utils/avatars";
import "./css/avatar.css";

export default function Avatar({
    name = "",
    profileImageUrl,
    avatarId = "leaf",
    className = ""
}) {
    const [imageFailed, setImageFailed] = useState(false);
    const avatar = AVATAR_OPTIONS.find((option) => option.id === avatarId) || AVATAR_OPTIONS[0];
    const classes = ["nutrify-avatar", className].filter(Boolean).join(" ");

    useEffect(() => {
        setImageFailed(false);
    }, [profileImageUrl]);

    if (profileImageUrl && !imageFailed) {
        return (
            <img
                className={`${classes} nutrify-avatar-image`}
                src={profileImageUrl}
                alt={`${name || "User"} profile picture`}
                referrerPolicy="no-referrer"
                onError={() => setImageFailed(true)}
            />
        );
    }

    return (
        <span
            className={`${classes} nutrify-avatar--${avatar.id}`}
            role="img"
            aria-label={`${name || "User"} ${avatar.label} avatar`}
        >
            <FontAwesomeIcon icon={avatar.icon} aria-hidden="true" />
        </span>
    );
}

Avatar.propTypes = {
    name:PropTypes.string,
    profileImageUrl:PropTypes.string,
    avatarId:PropTypes.string,
    className:PropTypes.string
};
