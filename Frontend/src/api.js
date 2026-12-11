// The Vite proxy keeps local API calls same-origin; production uses the deployed API by default.
const API_BASE_URL = import.meta.env.VITE_API_URL
    || (import.meta.env.DEV ? "/api" : "https://nutrify-api.vercel.app");

export default API_BASE_URL;
