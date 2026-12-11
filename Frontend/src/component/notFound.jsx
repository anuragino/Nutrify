import { Link } from "react-router-dom"

export default function NotFound(){
    return(
        <main className="container not-found-page">
            <div className="nf">
                <p className="not-found-eyebrow">PAGE NOT FOUND</p>
                <h1>This page wandered off.</h1>
                <p>The address may be outdated, or the page may have moved.</p>
                <div className="not-found-actions">
                    <Link className="btn" to="/register">Create an account</Link>
                    <Link className="link" to="/login">I already have an account</Link>
                </div>
            </div>
        </main>
    )
}