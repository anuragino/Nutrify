import { useContext, useEffect, useState } from "react";
import { authContext } from "../contexts/authContext";
import Header from "./header";
import Footer from "./footer";
import "./css/home.css";
import { Link,useNavigate } from "react-router-dom";
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faPlay } from '@fortawesome/free-solid-svg-icons';
import API_BASE_URL from "../api";
import { formatLocalDate, getLocalDateRange } from "../utils/date";
import Avatar from "./Avatar";



export default function Home() {
    const loggedData = useContext(authContext);
    
    // current Date diet Track
    const date = formatLocalDate(new Date());

    // Initialy when you hadn't eaten
    let [total, setTotal] = useState({
        totalCaloreis: 0,
        totalProtein: 0
    })
    const [loadError, setLoadError] = useState("")
    const [recentPosts, setRecentPosts] = useState([])
    const [postsError, setPostsError] = useState("")
    const [postsLoading, setPostsLoading] = useState(true)
    const [activePlan, setActivePlan] = useState(null)
    const [planError, setPlanError] = useState("")
    const userId = loggedData.loggedUser.userid
    const token = loggedData.loggedUser.token

    // Fetch the selected day's entries and aggregate the dashboard's calorie/protein summary.
    useEffect(()=>{
        setLoadError("");
        const range = new URLSearchParams(getLocalDateRange(date));
        fetch(`${API_BASE_URL}/track/${userId}/${date}?${range}`, {
            method: "GET",
            headers: {
                "Authorization": `Bearer ${token}`
            }
        })
        .then(async (response)=>{
            const data = await response.json();
            if (!response.ok) {
                throw new Error(data.message || "Could not load today's nutrition totals.");
            }
            if (!Array.isArray(data)) {
                throw new Error("The server returned an invalid nutrition log.");
            }

            let totalCopy = {
                totalCaloreis: 0,
                totalProtein: 0
            };
        
            data.forEach((item) => {
                if (item.details) {
                    totalCopy.totalCaloreis += item.details.calories || 0;
                    totalCopy.totalProtein += item.details.protein || 0;
                }
            });
        
            // setting Total to totalCopy data
            setTotal(totalCopy);
        })
        .catch((error)=>{
            setLoadError(error instanceof Error ? error.message : "Could not load today's nutrition totals.");
        })
    }, [date, token, userId])

    useEffect(() => {
        const controller = new AbortController();
        setPostsError("");
        setPostsLoading(true);
        fetch(`${API_BASE_URL}/blogs?scope=following`, {
            headers: { Authorization: `Bearer ${token}` },
            signal: controller.signal
        })
            .then(async (response) => {
                const data = await response.json();
                if (!response.ok) {
                    throw new Error(data.message || "Could not load community posts.");
                }
                if (!Array.isArray(data)) {
                    throw new Error("The server returned an invalid community feed.");
                }
                setRecentPosts(data.slice(0, 2));
            })
            .catch((error) => {
                if (error instanceof Error && error.name === "AbortError") return;
                setPostsError(error instanceof Error ? error.message : "Could not load community posts.");
            })
            .finally(() => {
                if (!controller.signal.aborted) setPostsLoading(false);
            });

        return () => controller.abort();
    }, [token])

    useEffect(() => {
        const controller = new AbortController();
        setPlanError("");
        fetch(`${API_BASE_URL}/plans/active`, {
            headers: { Authorization: `Bearer ${token}` },
            signal: controller.signal
        })
            .then(async (response) => {
                const data = await response.json();
                if (!response.ok) {
                    throw new Error(data.message || "Could not load your plan.");
                }
                setActivePlan(data.plan || null);
            })
            .catch((error) => {
                if (error instanceof Error && error.name === "AbortError") return;
                setPlanError(error instanceof Error ? error.message : "Could not load your plan.");
            });

        return () => controller.abort();
    }, [token])

    const { name } = loggedData.loggedUser;
    const firstName = name.trim().split(/\s+/)[0] || name;
    const calorieProgress = activePlan
        ? Math.min(100, Math.round(total.totalCaloreis / activePlan.targets.calories * 100))
        : 0;
    const proteinProgress = activePlan
        ? Math.min(100, Math.round(total.totalProtein / activePlan.targets.protein * 100))
        : 0;

    const navigate = useNavigate();

    return (
        <div className="container home-container">
            {/* Home */}
            <div className="welcome">
                <article className="wel-text">
                    <article className="intro-n">
                        <h1>Hey {firstName}!</h1>
                        <p>Good going today!</p>
                    </article>

                    <Link className="user-link" to="/profile">
                        <Avatar
                            className="user-img"
                            name={loggedData.loggedUser.name}
                            profileImageUrl={loggedData.loggedUser.profileImageUrl}
                            avatarId={loggedData.loggedUser.avatarId}
                        />
                    </Link>
                </article>

                

                <article className="micros" aria-label="Today's nutrition summary">
                <div className="micro-stat">
                    <span className="micro-value">{Math.round(total.totalCaloreis)}</span>
                    <span className="grey">Calories</span>
                </div>
                <div className="micro-stat">
                    <span className="micro-value">{Math.round(total.totalProtein)}g</span>
                    <span className="grey">Protein</span>
                </div>
                </article>
                {loadError && <p className="error" role="alert">{loadError}</p>}
            </div>

            <section className="home-plan-card" aria-labelledby="home-plan-title">
                <div className="home-plan-heading">
                    <span className="home-plan-icon" aria-hidden="true">+</span>
                    <div>
                        <p className="home-plan-eyebrow">{activePlan ? "YOUR DAILY PLAN" : "YOUR PERSONAL GOAL"}</p>
                        <h2 id="home-plan-title">
                            {activePlan ? "A steady step forward" : "Build a plan that fits you"}
                        </h2>
                    </div>
                </div>
                {planError ? (
                    <p className="home-plan-empty" role="status">{planError}</p>
                ) : activePlan ? (
                    <>
                        <div className="home-plan-targets">
                            <div><strong>{activePlan.targets.calories}</strong><span>kcal / day</span></div>
                            <div><strong>{activePlan.targets.protein} g</strong><span>protein</span></div>
                            <div><strong>{activePlan.targets.carbohydrates} g</strong><span>carbs</span></div>
                        </div>
                        <div className="home-plan-intake">
                            <div>
                                <span>Calories today</span>
                                <strong>{Math.round(total.totalCaloreis)} / {activePlan.targets.calories} kcal</strong>
                            </div>
                            <div
                                className="home-plan-progress"
                                role="progressbar"
                                aria-label="Calories consumed toward today's plan"
                                aria-valuemin="0"
                                aria-valuemax="100"
                                aria-valuenow={calorieProgress}
                            >
                                <span style={{ width: `${calorieProgress}%` }} />
                            </div>
                            <div className="home-plan-protein">
                                <span>Protein</span>
                                <strong>{Math.round(total.totalProtein)} / {activePlan.targets.protein} g</strong>
                                <span className="home-plan-protein-track">
                                    <span style={{ width: `${proteinProgress}%` }} />
                                </span>
                            </div>
                        </div>
                        <p className="home-plan-empty">
                            Goal: {activePlan.currentWeightKg} kg to {activePlan.targetWeightKg} kg · ends {activePlan.endDate}
                        </p>
                    </>
                ) : (
                    <p className="home-plan-empty">
                        Create a flexible nutrition plan and track your progress over the coming weeks.
                    </p>
                )}
                <Link className="home-plan-link" to="/plan">
                    {activePlan ? "View plan and check in" : "Create your plan"}
                </Link>
            </section>


            <section className="home-ban">
                <div className="ban-adds">
                    <section className="add-food" >
                        <article className="food-tagline">
                            <h2 className="moto-line">Find, track and eat healthy food.</h2>
                            <div className="f-subtag">
                                <h3>Discover, Monitor, and Savor Nutrient-Rich Choices</h3>
                                <h3>Explore, Monitor, and Indulge in Healthful Eating Habits</h3>
                            </div>
                        </article>
                        
                        <img className="cute-avo" src="/cute-avo.png" alt="" />
                    </section>

                    <section className="record">
                        <article className="food-tagline">
                            <h2>Track Your Progress!</h2>
                            <div className="f-subtag">
                                <h3> Monitor Your Journey to Success</h3>
                                <h3> Watch Your Progress Unfold</h3>
                            </div>
                        </article>
                        <button className="view-btn" onClick={()=>{
                                navigate("/diet")
                            }}>View now
                            <FontAwesomeIcon className="play-icon" icon={faPlay} />
                        </button>
                        
                    </section>
                </div>

                

                <section className="blogs">
                    <h2>Latest community stories</h2>
                    {postsError && <p className="home-posts-error" role="status">{postsError}</p>}
                    {postsLoading && <p className="home-posts-loading" role="status">Loading stories…</p>}
                    {!postsLoading && !postsError && recentPosts.length === 0 && (
                        <article className="home-blog-card home-blog-empty">
                            <div className="blog-img community-preview-art" aria-hidden="true">N</div>
                            <div className="read-text">
                                <h3>Your followed creators will show up here</h3>
                                <p>Explore community posts and follow creators to see their latest stories on your dashboard.</p>
                                <Link className="home-read-more" to="/read">Explore creators</Link>
                            </div>
                        </article>
                    )}
                    {recentPosts.map((post) => (
                        <article className="home-blog-card" key={post.id}>
                            <div className="blog-img community-preview-art" aria-hidden="true">
                                {(post.authorName || "N").trim().charAt(0).toUpperCase()}
                            </div>
                            <div className="read-text">
                                <h3>{post.title}</h3>
                                <span className="home-post-author">By {post.authorName}</span>
                                <p>{post.content}</p>
                                <Link className="home-read-more" to="/read">
                                    {post.upvoteCount} {post.upvoteCount === 1 ? "upvote" : "upvotes"} · Join the conversation
                                </Link>
                            </div>
                            {post.media?.[0] && (
                                <div className="home-blog-media">
                                    {post.media[0].resourceType === "video"
                                        ? (
                                            <video src={post.media[0].url} controls preload="metadata" playsInline />
                                        )
                                        : (
                                            <img
                                                src={post.media[0].url}
                                                alt={`Photo in ${post.title}`}
                                                loading="lazy"
                                            />
                                        )}
                                    {post.media.length > 1 && <span>+{post.media.length - 1} more attachments</span>}
                                </div>
                            )}
                        </article>
                    ))}

                    <div className="home-blog-footer">
                        <button className="btn" onClick={()=>{
                                navigate("/read")
                            }} >Open community  <FontAwesomeIcon className="play-icon" icon={faPlay} style={{color:"white"}} />
                        </button>
                    </div>
                    

                </section>
            </section>
            

            {/* importing Header Componet */}
            <Header />
            <Footer/>
        </div>
    );
}
