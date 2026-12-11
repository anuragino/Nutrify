const express = require('express')
const mongoose = require('mongoose')
const bcrpt = require('bcryptjs')
const cors = require('cors')


// Importing Models 
const userModel = require('./Models/userModel')
const foodModel = require("./Models/foodModel")
const trackModel = require("./Models/trackingModel")
const waterModel = require("./Models/waterModel")
const verifyToken = require('./verifyToken')
const { isValidDateOnly, isValidAmountMl } = require("./utils/waterValidation")
const { createAuthToken } = require("./utils/jwt")


// To hide private Keys and urls
const dotEnv = require("dotenv");
dotEnv.config({path:"./config.env"});
const mongoUrl = process.env.mongoUrl;


// connection 
const connectToDatabase = async()=>{
    try {
        let connection = await mongoose.connect(mongoUrl);
        console.log("Successfully connected to DB");
    } catch (err) {
        console.error(err);
    }
}


connectToDatabase()

const app = express()



// Middleware
app.use(express.json())
app.use(cors());

app.use(function (req, res, next) {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS, PUT, PATCH, DELETE');
    res.setHeader('Access-Control-Allow-Headers', 'X-Requested-With,content-type');
    res.setHeader('Access-Control-Allow-Credentials', true);
    next();
});



// endpoint for user registration
app.post('/register',(req,res)=>{
    let user = req.body;

    bcrpt.genSalt(10,(err,salt)=>{

        if(!err){
            bcrpt.hash(user.password,salt,async (err,hpass)=>{

                if(!err){  
                    user.password = hpass;
                    try{
                        let doc = await userModel.create(user)
                        res.status(201).send({message:"User Registered"})
                    }

                    catch(err){
                        console.log(err);
                        res.status(500).send({message:"Some Problem"})
                    }
                }
                else{
                    res.send({message:"Error while Hashing"})
                }
            })
        }
        else{
            res.send({message:"Error while generating Salt"})
        }
    })
})


// endpoint for login 
app.post('/login',async (req,res)=>{
    let userCred = req.body;

    try{
        const user = await userModel.findOne({ email: userCred.email });

        if(user!=null){
            bcrpt.compare(userCred.password,user.password, (err,success)=>{
                if(success==true){
                    
                    const secretKey = process.env.secretKey;
                    if (typeof secretKey !== "string" || secretKey.length === 0) {
                        return res.status(500).send({message:"Authentication is not configured"});
                    }

                    try {
                        const token = createAuthToken({email:userCred.email},secretKey);
                        res.send({message:"Login Success",token,userid:user._id,name:user.name});
                    } catch (err) {
                        console.error(err);
                        res.status(500).send({message:"Error while creating token"});
                    }
                }
                else{
                    res.status(403).send({message:"Incorrect password"})
                }  
            })
        }
        else{
            res.status(404).send({message:"User not found"})
        }
    }

    
    catch(err){
        console.log(err);
        res.status(500).send({message:"Some Problem while login"})
    }
    
})



// endpoint to get all foods info
app.get("/foods",verifyToken,async (req,res)=>{
    try{
        const foods = await foodModel.find();
        res.send({message:"List of All food persent",foods});
    }
    catch(err){
        console.log(err);
        res.status(500).send({message:"Error while fetching the foods"})
    }
});


//endpoint to fetch single food by name
app.get("/foods/:name",verifyToken,async (req,res)=>{
    const name = req.params.name;
    try{
        // $regex is used to find pattern like name = pan,
        //  it will show panner ,panner tika,etc
        // $option:'i' is for case insenstivity AnuR = anur
        const food = await foodModel.find({name:{$regex:name,$options:'i'}});
        if(food.length!==0){
            res.send(food);
        }
        else{
            res.status(404).send({message:"food item not found"})
        }
        
    }
    catch(err){
        console.log(err);
        res.status(500).send({message:"Error while fetching Single food item"})
    }
});



// endpoint to track a food
app.post("/track",verifyToken,async (req,res)=>{
    let trackData = req.body;
    try{
        let data = await trackModel.create(trackData);
        console.log(data)
        res.status(201).send({message:"Food Added"});
    }
    catch(err){
        console.log(err);
        res.status(500).send({message:"Error while tracking"})
    }
})


// endpoint to fetch all food eaten by a person
app.get("/track/:userId/:date",verifyToken,async (req,res)=>{
    let user = req.params.userId;
    let date = new Date(req.params.date);
    // Date Stuff was trickie for us 
    // In url for checking api Date format : MM-DD-YYYY
    // in JS date.getMonth() ->[0,11] so we have to add 1 to get correct month.
    let strDate = date.getDate() +'/'+ (date.getMonth()+1) +'/'+ date.getFullYear();
    try{
        let foods = await trackModel.find({userId:user,eatenDate:strDate})
                                    .populate('userId').populate('foodId')
        res.send(foods);
    }
    catch(err){
        console.log(err);
        res.status(500).send({message:"Error while tracking user data"})
    }
})

function getAuthenticatedEmail(req,res) {
    const email = req.auth?.email;
    if (typeof email !== "string" || email.length === 0) {
        res.status(403).send({message:"Invalid Token"});
        return null;
    }

    return email;
}

app.get("/water/goal",verifyToken,async (req,res)=>{
    const email = getAuthenticatedEmail(req,res);
    if (!email) return;

    try {
        const user = await userModel.findOne({email}).select("waterGoalMl");
        if (!user) {
            return res.status(404).send({message:"User not found"});
        }

        res.send({waterGoalMl:user.waterGoalMl ?? 2000});
    } catch (err) {
        console.error(err);
        res.status(500).send({message:"Error while fetching water goal"});
    }
});

app.put("/water/goal",verifyToken,async (req,res)=>{
    const { goalMl } = req.body || {};
    if (!isValidAmountMl(goalMl)) {
        return res.status(400).send({message:"Water goal must be a positive whole number of milliliters"});
    }
    const email = getAuthenticatedEmail(req,res);
    if (!email) return;

    try {
        const user = await userModel.findOneAndUpdate(
            {email},
            {$set:{waterGoalMl:goalMl}},
            {new:true,runValidators:true}
        ).select("waterGoalMl");
        if (!user) {
            return res.status(404).send({message:"User not found"});
        }

        res.send({waterGoalMl:user.waterGoalMl});
    } catch (err) {
        console.error(err);
        res.status(500).send({message:"Error while saving water goal"});
    }
});

// Water entries are always scoped to the account in the signed token, not a client-supplied user id.
app.get("/water/:date",verifyToken,async (req,res)=>{
    const { date } = req.params;
    if (!isValidDateOnly(date)) {
        return res.status(400).send({message:"Date must be a valid YYYY-MM-DD date"});
    }
    const email = getAuthenticatedEmail(req,res);
    if (!email) return;

    try {
        const user = await userModel.findOne({email}).select("_id");
        if (!user) {
            return res.status(404).send({message:"User not found"});
        }

        const entries = await waterModel.find({userId:user._id,logDate:date})
                                        .sort({createdAt:-1});
        res.send(entries);
    } catch (err) {
        console.error(err);
        res.status(500).send({message:"Error while fetching water entries"});
    }
});

app.post("/water",verifyToken,async (req,res)=>{
    const { amountMl, date } = req.body || {};
    if (!isValidAmountMl(amountMl)) {
        return res.status(400).send({message:"Amount must be a positive whole number of milliliters"});
    }
    if (!isValidDateOnly(date)) {
        return res.status(400).send({message:"Date must be a valid YYYY-MM-DD date"});
    }
    const email = getAuthenticatedEmail(req,res);
    if (!email) return;

    try {
        const user = await userModel.findOne({email}).select("_id");
        if (!user) {
            return res.status(404).send({message:"User not found"});
        }

        const entry = await waterModel.create({
            userId:user._id,
            amountMl,
            logDate:date
        });
        res.status(201).send(entry);
    } catch (err) {
        console.error(err);
        res.status(500).send({message:"Error while saving water entry"});
    }
});

app.listen(8000,()=>{
    console.log("Connection Established")
})

app.get('/',(req,res,next)=>{
    res.status(200).json({
      message:'bad request'
    })
})

module.exports = app;
