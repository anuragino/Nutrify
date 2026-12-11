import API_BASE_URL from "../api";

// Validate the shared token response used by every authentication method.
export async function postAuthRequest(path, body) {
    const response = await fetch(`${API_BASE_URL}${path}`, {
        method:"POST",
        body:JSON.stringify(body),
        headers:{"Content-Type":"application/json"}
    });
    const data = await response.json();

    if (!response.ok) {
        throw new Error(data.message || "Unable to sign in. Please try again.");
    }
    if (typeof data.token !== "string" || data.token.length === 0) {
        throw new Error(data.message || "The server did not return a login token.");
    }

    return data;
}
