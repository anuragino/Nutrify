require("./utils/loadEnv");

const express = require('express')
const mongoose = require('mongoose')
const bcrpt = require('bcryptjs')
const cors = require('cors')
const { OAuth2Client } = require("google-auth-library")


// Importing Models 
const userModel = require('./Models/userModel')
const emailOtpModel = require("./Models/emailOtpModel")
const foodModel = require("./Models/foodModel")
const trackModel = require("./Models/trackingModel")
const waterModel = require("./Models/waterModel")
const verifyToken = require('./verifyToken')
const { isValidDateOnly, isValidAmountMl } = require("./utils/waterValidation")
const { getFoodLogDate, getFoodLogDateVariants, parseFoodLogDateRange } = require("./utils/foodDate")
const { sendAuthSession } = require("./utils/authSession")
const { generateEmailOtp, hashEmailOtp, verifyEmailOtp } = require("./utils/emailOtp")
const { sendEmailOtp } = require("./utils/email")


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
const googleAuthClient = new OAuth2Client()
const otpRequestMessages = {
    login:"If an account exists for this email, a sign-in code has been sent.",
    register:"If this email can be registered, a verification code has been sent."
}
const otpExpiryMs = 10 * 60 * 1000
const otpRequestWindowMs = 60 * 60 * 1000
const otpResendDelayMs = 60 * 1000
const maxOtpRequestsPerWindow = 5
const maxOtpAttempts = 5

function normalizeEmail(email) {
    return typeof email === "string" ? email.trim().toLowerCase() : "";
}

function isValidEmail(email) {
    return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

// Collation keeps older mixed-case addresses usable while new addresses are normalized.
function findUserByEmail(email) {
    return userModel.findOne({email}).collation({locale:"en",strength:2});
}

function getOptionalAge(age) {
    if (age === undefined || age === null || age === "") return {valid:true,value:undefined};
    const value = Number(age);
    return {
        valid:Number.isInteger(value) && value >= 15 && value <= 100,
        value
    };
}

// Apply per-email cooldowns and rate limits while keeping account existence private.
async function handleEmailOtpRequest(req,res,purpose) {
    const email = normalizeEmail(req.body?.email);
    if (!isValidEmail(email)) {
        return res.status(400).send({message:"Enter a valid email address"});
    }

    const secretKey = process.env.secretKey;
    if (typeof secretKey !== "string" || secretKey.length === 0) {
        return res.status(500).send({message:"Authentication is not configured"});
    }

    try {
        const user = await findUserByEmail(email).select("_id");
        const message = otpRequestMessages[purpose];
        // Keep responses generic so callers cannot discover registered addresses.
        if (purpose === "register" && user) {
            return res.status(202).send({message});
        }

        const now = new Date();
        const previousRequest = await emailOtpModel.findOne({email});
        const isWithinWindow = previousRequest
            && now.getTime() - previousRequest.requestWindowStartedAt.getTime() < otpRequestWindowMs;
        const requestWindowStartedAt = isWithinWindow ? previousRequest.requestWindowStartedAt : now;
        const requestCount = isWithinWindow ? previousRequest.requestCount + 1 : 1;
        const isCoolingDown = previousRequest
            && now.getTime() - previousRequest.lastSentAt.getTime() < otpResendDelayMs;

        if (isCoolingDown || (isWithinWindow && previousRequest.requestCount >= maxOtpRequestsPerWindow)) {
            return res.status(202).send({message});
        }

        const code = generateEmailOtp();
        await emailOtpModel.findOneAndUpdate(
            {email},
            {$set:{
                email,
                purpose,
                codeHash:hashEmailOtp(email,code,secretKey),
                codeExpiresAt:new Date(now.getTime() + otpExpiryMs),
                attempts:0,
                lastSentAt:now,
                requestWindowStartedAt,
                requestCount,
                expiresAt:new Date(now.getTime() + otpRequestWindowMs)
            }},
            {upsert:true,new:true,runValidators:true}
        );

        const shouldSend = purpose === "register" ? !user : Boolean(user);
        if (shouldSend) {
            try {
                await sendEmailOtp(email,code,purpose);
            } catch (error) {
                console.error(error);
                return res.status(503).send({message:"Email delivery is temporarily unavailable"});
            }
        }

        return res.status(202).send({message});
    } catch (error) {
        console.error(error);
        return res.status(500).send({message:"Unable to request a verification code"});
    }
}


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



// Create a password account after normalizing and checking the submitted email.
app.post('/register',async (req,res)=>{
    const { name, password, age } = req.body || {};
    const email = normalizeEmail(req.body?.email);
    const optionalAge = getOptionalAge(age);
    if (typeof name !== "string" || name.trim().length === 0
        || !isValidEmail(email) || typeof password !== "string" || password.length === 0) {
        return res.status(400).send({message:"Name, valid email, and password are required"});
    }
    if (!optionalAge.valid) {
        return res.status(400).send({message:"Age must be a whole number from 15 to 100"});
    }

    try {
        const existingUser = await findUserByEmail(email).select("_id");
        if (existingUser) {
            return res.status(409).send({message:"An account with this email already exists"});
        }
        const hashedPassword = await bcrpt.hash(password, 10);
        await userModel.create({
            name:name.trim(),
            email,
            password:hashedPassword,
            age:optionalAge.value
        });
        return res.status(201).send({message:"User Registered"});
    } catch (error) {
        if (error.code === 11000) {
            return res.status(409).send({message:"An account with this email already exists"});
        }
        console.error(error);
        return res.status(500).send({message:"Some Problem"});
    }
})


// Authenticate password accounts and return the shared Nutrify session response.
app.post('/login',async (req,res)=>{
    const userCred = req.body || {};
    const email = normalizeEmail(userCred.email);
    if (!isValidEmail(email) || typeof userCred.password !== "string") {
        return res.status(400).send({message:"Valid email and password are required"});
    }

    try{
        const user = await findUserByEmail(email);

        if(user!=null){
            if (!user.password) {
                return res.status(403).send({message:"Use Google sign-in or email code for this account"});
            }
            const success = await bcrpt.compare(userCred.password,user.password);
            if (!success) {
                return res.status(403).send({message:"Incorrect password"});
            }
            return sendAuthSession(user,res);
        }
        else{
            return res.status(404).send({message:"User not found"});
        }
    }

    
    catch(err){
        console.error(err);
        return res.status(500).send({message:"Some Problem while login"});
    }
    
})

// Verify Google's signed ID token before linking an account or creating a new one.
app.post("/auth/google", async (req,res)=>{
    const clientId = process.env.GOOGLE_CLIENT_ID;
    const credential = req.body?.credential;
    if (!clientId) {
        return res.status(500).send({message:"Google sign-in is not configured"});
    }
    if (typeof credential !== "string" || credential.length === 0 || credential.length > 10000) {
        return res.status(400).send({message:"A Google credential is required"});
    }

    let payload;
    try {
        const ticket = await googleAuthClient.verifyIdToken({
            idToken:credential,
            audience:clientId
        });
        payload = ticket.getPayload();
    } catch {
        return res.status(401).send({message:"Google sign-in could not be verified"});
    }

    if (typeof payload?.sub !== "string" || !payload.email || payload.email_verified !== true) {
        return res.status(401).send({message:"Google sign-in could not be verified"});
    }

    const email = normalizeEmail(payload.email);
    if (!isValidEmail(email)) {
        return res.status(401).send({message:"Google sign-in could not be verified"});
    }

    try {
        let user = await userModel.findOne({googleId:payload.sub});
        if (!user) {
            user = await findUserByEmail(email);
            if (user?.googleId && user.googleId !== payload.sub) {
                return res.status(409).send({message:"This email is linked to a different Google account"});
            }
            if (user) {
                user.googleId = payload.sub;
                user.emailVerified = true;
                if (!user.name && payload.name) user.name = payload.name;
                await user.save();
            } else {
                user = await userModel.create({
                    name:payload.name || email.split("@")[0],
                    email,
                    googleId:payload.sub,
                    emailVerified:true
                });
            }
        }
        return sendAuthSession(user,res);
    } catch (error) {
        if (error.code === 11000) {
            return res.status(409).send({message:"This Google account is already linked"});
        }
        console.error(error);
        return res.status(500).send({message:"Unable to sign in with Google"});
    }
});

app.post("/auth/email-otp/request", async (req,res)=>{
    return handleEmailOtpRequest(req,res,"login");
});

// The registration variant sends a code only for addresses without an account.
app.post("/auth/email-otp/register/request", async (req,res)=>{
    return handleEmailOtpRequest(req,res,"register");
});

// Verify and consume a one-time login code before issuing a session.
app.post("/auth/email-otp/verify", async (req,res)=>{
    const email = normalizeEmail(req.body?.email);
    const code = req.body?.code;
    if (!isValidEmail(email) || typeof code !== "string" || !/^\d{6}$/.test(code)) {
        return res.status(400).send({message:"Enter a valid email and six-digit code"});
    }

    const secretKey = process.env.secretKey;
    if (typeof secretKey !== "string" || secretKey.length === 0) {
        return res.status(500).send({message:"Authentication is not configured"});
    }

    try {
        const now = new Date();
        const otp = await emailOtpModel.findOne({email,purpose:"login"});
        const isUsable = otp
            && otp.codeExpiresAt > now
            && otp.attempts < maxOtpAttempts;
        const codeIsValid = isUsable
            && verifyEmailOtp(email,code,otp.codeHash,secretKey);

        if (!codeIsValid) {
            if (isUsable) {
                await emailOtpModel.updateOne(
                    {_id:otp._id,attempts:{$lt:maxOtpAttempts}},
                    {$inc:{attempts:1}}
                );
            }
            return res.status(401).send({message:"Invalid or expired sign-in code"});
        }

        const user = await findUserByEmail(email);
        if (!user) {
            await emailOtpModel.deleteOne({_id:otp._id});
            return res.status(401).send({message:"Invalid or expired sign-in code"});
        }

        // Atomically consume the challenge so concurrent requests cannot reuse the code.
        const consumedOtp = await emailOtpModel.findOneAndDelete({
            _id:otp._id,
            codeHash:otp.codeHash,
            attempts:{$lt:maxOtpAttempts},
            codeExpiresAt:{$gt:now}
        });
        if (!consumedOtp) {
            return res.status(401).send({message:"Invalid or expired sign-in code"});
        }

        if (!user.emailVerified) {
            user.emailVerified = true;
            await user.save();
        }
        return sendAuthSession(user,res);
    } catch (error) {
        console.error(error);
        return res.status(500).send({message:"Unable to verify sign-in code"});
    }
});

// Create passwordless accounts only after the email verification code is consumed.
app.post("/auth/email-otp/register/verify", async (req,res)=>{
    const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";
    const email = normalizeEmail(req.body?.email);
    const code = req.body?.code;
    const age = getOptionalAge(req.body?.age);
    if (!name || !isValidEmail(email) || typeof code !== "string" || !/^\d{6}$/.test(code)) {
        return res.status(400).send({message:"Enter your name, a valid email, and six-digit code"});
    }
    if (!age.valid) {
        return res.status(400).send({message:"Age must be a whole number from 15 to 100"});
    }

    const secretKey = process.env.secretKey;
    if (typeof secretKey !== "string" || secretKey.length === 0) {
        return res.status(500).send({message:"Authentication is not configured"});
    }

    try {
        const now = new Date();
        const otp = await emailOtpModel.findOne({email,purpose:"register"});
        const isUsable = otp
            && otp.codeExpiresAt > now
            && otp.attempts < maxOtpAttempts;
        const codeIsValid = isUsable
            && verifyEmailOtp(email,code,otp.codeHash,secretKey);

        if (!codeIsValid) {
            if (isUsable) {
                await emailOtpModel.updateOne(
                    {_id:otp._id,attempts:{$lt:maxOtpAttempts}},
                    {$inc:{attempts:1}}
                );
            }
            return res.status(401).send({message:"Invalid or expired verification code"});
        }

        if (await findUserByEmail(email).select("_id")) {
            await emailOtpModel.deleteOne({_id:otp._id});
            return res.status(409).send({message:"An account with this email already exists"});
        }

        const consumedOtp = await emailOtpModel.findOneAndDelete({
            _id:otp._id,
            purpose:"register",
            codeHash:otp.codeHash,
            attempts:{$lt:maxOtpAttempts},
            codeExpiresAt:{$gt:now}
        });
        if (!consumedOtp) {
            return res.status(401).send({message:"Invalid or expired verification code"});
        }

        // Deleting the challenge first ensures the same code cannot create two accounts.
        const user = await userModel.create({
            name,
            email,
            age:age.value,
            emailVerified:true,
            emailOtpEnabled:true
        });
        return sendAuthSession(user,res);
    } catch (error) {
        if (error.code === 11000) {
            return res.status(409).send({message:"An account with this email already exists"});
        }
        console.error(error);
        return res.status(500).send({message:"Unable to verify your email"});
    }
});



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


// Search food names case-insensitively so partial queries return matching foods.
app.get("/foods/:name",verifyToken,async (req,res)=>{
    const name = req.params.name;
    try{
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
    const trackData = req.body || {};
    const eatenDate = trackData.eatenDate ?? getFoodLogDate();
    if (!isValidDateOnly(eatenDate)) {
        return res.status(400).send({message:"Food log date must be a valid YYYY-MM-DD date"});
    }

    try{
        let data = await trackModel.create({...trackData,eatenDate});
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
    const { userId:user, date } = req.params;
    if (!isValidDateOnly(date)) {
        return res.status(400).send({message:"Date must be a valid YYYY-MM-DD date"});
    }

    const hasDateRange = req.query.startAt !== undefined || req.query.endAt !== undefined;
    const dateRange = parseFoodLogDateRange(req.query.startAt, req.query.endAt);
    if (hasDateRange && !dateRange) {
        return res.status(400).send({message:"Food history range must be a valid local-day range"});
    }

    try{
        const dateFilters = dateRange
            ? [
                {eatenDate:date},
                {createdAt:{$gte:dateRange.start,$lt:dateRange.end}}
            ]
            : [{eatenDate:{$in:getFoodLogDateVariants(date)}}];
        let foods = await trackModel.find({
            userId:user,
            $or:dateFilters
        })
                                    .populate('userId').populate('foodId')
        res.send(foods);
    }
    catch(err){
        console.log(err);
        res.status(500).send({message:"Error while tracking user data"})
    }
})

// Read the account identity from verified token claims, never from client input.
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
