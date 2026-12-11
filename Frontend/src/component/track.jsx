import { useContext, useEffect, useState } from "react"
import { authContext } from "../contexts/authContext"
import Food from "./food";
import Header from "./header"
import "./css/track.css"
import { useNavigate } from "react-router-dom";
import TypingText from "./Animation/typingText";
import{ FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faMagnifyingGlass,faArrowLeft,faArrowLeftLong} from "@fortawesome/free-solid-svg-icons";
import API_BASE_URL from "../api";


export default function Track(){

    const loggedData = useContext(authContext);
    const [foodItems,setFoodItems] = useState([]);
    const [food,setFood] = useState(null);


    const [visible,setVisible] = useState(false);

    const navigate = useNavigate();


    const [searchValue, setSearchValue] = useState('');
    const [searchError, setSearchError] = useState("");
    function setName(item){
        setSearchValue(item.name); // Set the search input value to item.name
    };

    function searchFood(event){
        // If you type something in the search box
        setSearchValue(event.target.value);
        setSearchError("");

        // fetch data from db only if there's a value
        if(event.target.value.length!==0){
            // fetch data from db
            fetch(`${API_BASE_URL}/foods/${event.target.value}`,{
                method:"GET",
                headers:{
                    "Authorization" : `Bearer ${loggedData.loggedUser.token}`
                }
            })
            .then(async (response)=>{
                const data = await response.json();
                if (!response.ok && response.status !== 404) {
                    throw new Error(data.message || "Could not search for food.");
                }
                return data;
            })
            .then((data)=>{
                // if foodItem do exist i.e. array exist (No message will came)
                if(data.message===undefined){
                    setFoodItems(data);
                }
                // if foodItem is not present and message appear(food not found)
                else{
                    setFoodItems([]);
                    setSearchError("No matching food found.");
                }
            })
            .catch((error)=>{
                setFoodItems([]);
                setSearchError(error instanceof Error ? error.message : "Could not search for food.");
            });

        }
        // when we clear the search name should gone.
        else{
            setFoodItems([]);
            setSearchValue('');
            setSearchError("");
        }
    }

    return (
        
        <section className="container track-container" >
                <div className="back-arrow">
                    <FontAwesomeIcon className="bak-arr" icon={faArrowLeftLong} style={{color: "#49b46d",}}  onClick={()=>{
                        navigate("/home")
                    }}/>
                    {/* <FontAwesomeIcon className="bak-arr" icon={faArrowLeft} style={{color: "#49b46d",}}  onClick={()=>{
                    navigate("/home")
                }} />  */}
                    <p>Add Food items</p>
                </div>
              <div className="search">
                    <FontAwesomeIcon className="search-icon" icon={faMagnifyingGlass} style={{color: "#49b46b",}} />

                    <input type="search" className="search-inp"
                    onClick={()=>{
                        setVisible(true);
                    }}
                    onChange={searchFood} 
                    placeholder="Search for food..."
                    value={searchValue}
                    /> 
                

                {
                      // when you type smthg
                      visible&&foodItems.length!==0?
                      (
                        <div className="search-results">
                            {
                                foodItems.map((item)=>{
                                    return (
                                    <div className="search-item" key={item._id}>
                                        <p className="food-item" onClick={()=>{
                                            setFood(item);
                                            setVisible(false);
                                            setName(item);
                                        }} > {item.name} </p>
                                    </div>   
                                    )
                                })
                            }

                        </div> 
                    ):null
                    // : (
                    //     <div className="notF">
                    //         <img src="/empty.png" alt="" />
                    //         <h2>No result Found</h2>
                    //         <p>Try searching for a different keyword</p>
                    //         <p>or tweek your search a liitle</p>
                    //     </div>

                    // )
                
                }

              </div>
              {searchError && <p className="error" role="status">{searchError}</p>}

              {/* Animated text hovering
              {
                    
                    placeText?
                    <span className="placeText">
                        <TypingText text="Search for food.... " />
                    </span>:null
              } */}

              {/* Fodd items */}

              {
                    food!==null?
                    <Food food = {food}/>
                    :
                    (
                        <div className="notF">
                            <img src="/searchfood.png" alt="" />
                            <span className="placeText">
                                <TypingText text="Search For the food item you consumed... " />
                            </span>
                        </div>

                    )
              }

              {/* importing Header Componet */}
              <div className="addFoot">
              <Header/>
              </div>
              
              

        </section>
    )
}
