import { BrowserRouter,Routes,Route } from 'react-router-dom'
import { useState } from 'react'
import './App.css'

// import compontents
import Register from './component/register'
import Login from './component/login'
import NotFound from './component/notFound'
import Track  from './component/track'
import { authContext } from './contexts/authContext'
import Private from './component/Private'
import Diet from './component/deit'
import Home from './component/home'
import Read from './component/read'
import { Profile } from './component/profile'
import Water from './component/water'
import Plan from './component/plan'


function App() {

  // Restore the session so a page refresh does not sign the user out.
  const [loggedUser,setLoggedUser] = useState(JSON.parse(localStorage.getItem("nutrify-user")));


  return (
    <>
      <authContext.Provider  value={{loggedUser,setLoggedUser}}>
      <BrowserRouter>
          <Routes>
            <Route path='/' element={<Private Compontent={Home}/>}/>
            <Route path='/register' element={<Register/>}/>
            <Route path='/login' element={<Login/>}/>
            <Route path='/home' element={<Private Compontent={Home}/>}/>
            <Route path='/track' element={<Private Compontent={Track}/>}/>
            <Route path='/diet' element={<Private Compontent={Diet}/>}/>
            <Route path='/read' element={<Private Compontent={Read}/>}/>
            <Route path='/profile' element={<Private Compontent={Profile}/>}/>
            <Route path='/water' element={<Private Compontent={Water}/>}/>
            <Route path='/plan' element={<Private Compontent={Plan}/>}/>

            <Route path='*' element={<NotFound/>}/>
          </Routes>
        </BrowserRouter>
      </authContext.Provider>
      
    </>
  )
}

export default App
