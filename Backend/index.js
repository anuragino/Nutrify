require("./utils/loadEnv");

const express = require('express')
const mongoose = require('mongoose')
const bcrpt = require('bcryptjs')
const cors = require('cors')
const multer = require("multer")
const { OAuth2Client } = require("google-auth-library")


// Importing Models 
const userModel = require('./Models/userModel')
const emailOtpModel = require("./Models/emailOtpModel")
const foodModel = require("./Models/foodModel")
const trackModel = require("./Models/trackingModel")
const waterModel = require("./Models/waterModel")
const blogModel = require("./Models/blogModel")
const nutritionPlanModel = require("./Models/nutritionPlanModel")
const verifyToken = require('./verifyToken')
const { isValidDateOnly, isValidAmountMl } = require("./utils/waterValidation")
const { getFoodLogDate, getFoodLogDateVariants, parseFoodLogDateRange } = require("./utils/foodDate")
const { sendAuthSession } = require("./utils/authSession")
const { generateEmailOtp, hashEmailOtp, verifyEmailOtp } = require("./utils/emailOtp")
const { sendEmailOtp } = require("./utils/email")
const { getFoodDetails, searchFoods } = require("./utils/usdaFoodData")
const {
    validatePlanInput,
    validateTargetAdjustments,
    calculateNutritionTargets
} = require("./utils/nutritionPlan")
const {
    MAX_FOOD_IMAGE_BYTES,
    identifyFoodsFromImage,
    isSupportedFoodImage,
    validateFoodImage
} = require("./utils/geminiFoodVision")
const { normalizeCommentInput, normalizePostInput, serializeBlog } = require("./utils/blogs")
const {
    BLOG_MEDIA_MIME_TYPES,
    MAX_BLOG_MEDIA_FILE_BYTES,
    MAX_BLOG_MEDIA_FILES,
    getBlogMediaResourceType,
    validateBlogMediaFiles
} = require("./utils/blogMedia")
const {
    getGoogleProfileImageUrl,
    getProfilePictureData,
    isAvatarId,
    isProfileImageBuffer,
    isProfileImageMimeType
} = require("./utils/profilePicture")
const {
    deleteBlogMedia,
    deleteProfileImage,
    isCloudinaryConfigured,
    uploadBlogMedia,
    uploadProfileImage
} = require("./utils/cloudinary")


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


if (process.env.NODE_ENV !== "test") {
    connectToDatabase();
}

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
const profileImageUpload = multer({
    storage:multer.memoryStorage(),
    limits:{fileSize:5 * 1024 * 1024,files:1},
    fileFilter(req,file,callback) {
        if (!isProfileImageMimeType(file.mimetype)) {
            return callback(new Error("Choose a JPEG, PNG, or WebP image."));
        }
        callback(null,true);
    }
});
const blogMediaUpload = multer({
    storage:multer.memoryStorage(),
    limits:{fileSize:MAX_BLOG_MEDIA_FILE_BYTES,files:MAX_BLOG_MEDIA_FILES},
    fileFilter(req,file,callback) {
        if (!BLOG_MEDIA_MIME_TYPES.includes(file.mimetype)) {
            return callback(new Error("Use JPEG, PNG, or WebP photos, or MP4, WebM, or MOV videos."));
        }
        callback(null,true);
    }
});
const foodImageUpload = multer({
    storage:multer.memoryStorage(),
    limits:{fileSize:MAX_FOOD_IMAGE_BYTES,files:1},
    fileFilter(req,file,callback) {
        if (!isSupportedFoodImage(file.mimetype)) {
            return callback(new Error("Choose a JPEG, PNG, or WebP food photo."));
        }
        callback(null,true);
    }
});

function handleProfileImageUpload(req,res,next) {
    profileImageUpload.single("avatar")(req,res,(error) => {
        if (error) {
            const message = error.code === "LIMIT_FILE_SIZE"
                ? "Profile pictures must be 5 MB or smaller."
                : error.message;
            return res.status(400).send({message});
        }
        if (!req.file) {
            return res.status(400).send({message:"Choose a profile picture to upload."});
        }
        if (!isProfileImageBuffer(req.file.buffer,req.file.mimetype)) {
            return res.status(400).send({message:"The uploaded file is not a valid JPEG, PNG, or WebP image."});
        }
        next();
    });
}

function handleBlogMediaUpload(req,res,next) {
    blogMediaUpload.array("media",MAX_BLOG_MEDIA_FILES)(req,res,(error) => {
        if (error) {
            const message = error.code === "LIMIT_FILE_SIZE"
                ? "Each photo or video must be 25 MB or smaller."
                : error.code === "LIMIT_FILE_COUNT"
                    ? `Choose no more than ${MAX_BLOG_MEDIA_FILES} photos or videos.`
                    : error.message;
            return res.status(400).send({message});
        }

        const validation = validateBlogMediaFiles(req.files || []);
        if (validation.error) {
            return res.status(400).send({message:validation.error});
        }
        next();
    });
}

function handleFoodImageUpload(req,res,next) {
    foodImageUpload.single("image")(req,res,(error) => {
        if (error) {
            const message = error.code === "LIMIT_FILE_SIZE"
                ? "Food photos must be 8 MB or smaller."
                : error.message;
            return res.status(400).send({message});
        }

        const validation = validateFoodImage(req.file);
        if (validation.error) {
            return res.status(400).send({message:validation.error});
        }
        next();
    });
}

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
    const googleProfileImageUrl = getGoogleProfileImageUrl(payload.picture);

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
                    emailVerified:true,
                    profileImageUrl:googleProfileImageUrl,
                    profilePictureSource:googleProfileImageUrl ? "google" : null
                });
            }
        }
        if (googleProfileImageUrl
            && (!user.profilePictureSource || user.profilePictureSource === "google")
            && user.profileImageUrl !== googleProfileImageUrl) {
            user.profileImageUrl = googleProfileImageUrl;
            user.profilePictureSource = "google";
            await user.save();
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

app.get("/foods/usda/search",verifyToken,async (req,res)=>{
    const query = typeof req.query.q === "string" ? req.query.q.trim() : "";
    if (query.length < 2 || query.length > 100) {
        return res.status(400).send({message:"Search terms must be between 2 and 100 characters."});
    }

    try {
        const foods = await searchFoods(query);
        return res.send({foods});
    } catch (error) {
        console.error("USDA food search failed",error.code || "USDA_ERROR",error.status || "");
        const status = error.code === "USDA_API_KEY_MISSING" || error.code === "USDA_RATE_LIMIT"
            ? 503
            : 502;
        return res.status(status).send({
            message:status === 503
                ? "The USDA food catalog is temporarily unavailable."
                : "Could not search the USDA food catalog."
        });
    }
});

app.get("/foods/usda/:fdcId",verifyToken,async (req,res)=>{
    const { fdcId } = req.params;
    if (!/^\d{1,12}$/.test(fdcId)) {
        return res.status(400).send({message:"A valid USDA food ID is required."});
    }

    try {
        const food = await getFoodDetails(fdcId);
        return res.send({food});
    } catch (error) {
        console.error("USDA food details failed",error.code || "USDA_ERROR",error.status || "");
        const status = error.code === "USDA_API_KEY_MISSING" || error.code === "USDA_RATE_LIMIT"
            ? 503
            : 502;
        return res.status(status).send({
            message:status === 503
                ? "The USDA food catalog is temporarily unavailable."
                : "Could not load USDA food details."
        });
    }
});

app.post("/foods/identify",verifyToken,handleFoodImageUpload,async (req,res) => {
    if (!process.env.GEMINI_API_KEY?.trim()) {
        return res.status(503).send({message:"Photo identification is not configured yet."});
    }

    try {
        const foods = await identifyFoodsFromImage(req.file.buffer,req.file.mimetype);
        return res.send({
            foods,
            notice:"Photo matches and portion weights are estimates. Choose a food and confirm the serving before logging."
        });
    } catch (error) {
        console.error("Gemini food identification failed",error.code || "GEMINI_ERROR",error.status || "");
        const status = error.code === "GEMINI_RATE_LIMIT" ? 503 : 502;
        return res.status(status).send({
            message:status === 503
                ? "Photo identification is temporarily rate-limited. Try again shortly."
                : "Could not identify foods in this photo."
        });
    }
});

// Search food names case-insensitively so partial queries return matching foods.
app.get("/foods/:name",verifyToken,async (req,res)=>{
    const name = req.params.name.trim();
    if (!name || name.length > 100) {
        return res.status(400).send({message:"Food search terms must be between 1 and 100 characters."});
    }

    const escapedName = name.replace(/[.*+?^${}()|[\]\\]/g,"\\$&");
    try{
        const food = await foodModel.find({name:{$regex:escapedName,$options:'i'}});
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
    const email = getAuthenticatedEmail(req,res);
    if (!email) return;
    const eatenDate = trackData.eatenDate ?? getFoodLogDate();
    if (!isValidDateOnly(eatenDate)) {
        return res.status(400).send({message:"Food log date must be a valid YYYY-MM-DD date"});
    }

    try{
        const user = await findUserByEmail(email).select("_id");
        if (!user) {
            return res.status(404).send({message:"User not found"});
        }

        const source = trackData.foodSource || "local";
        const quantity = Number(trackData.quantity);
        const portionAmount = Number(trackData.portionAmount ?? trackData.quantity);
        const foodName = typeof trackData.foodName === "string" ? trackData.foodName.trim() : "";
        const portionLabel = typeof trackData.portionLabel === "string"
            ? trackData.portionLabel.trim()
            : "g";
        const nutrientNames = [
            "calories",
            "protein",
            "carbohydrates",
            "fat",
            "fiber",
            "sugars",
            "sodium",
            "potassium",
            "calcium",
            "iron",
            "vitaminC",
            "vitaminD"
        ];
        const details = {};
        for (const nutrientName of nutrientNames) {
            const value = trackData.details?.[nutrientName];
            if (value === null || value === undefined || value === "") {
                details[nutrientName] = null;
                continue;
            }
            const numericValue = Number(value);
            if (!Number.isFinite(numericValue) || numericValue < 0 || numericValue > 1000000) {
                return res.status(400).send({message:"Food nutrition values must be valid non-negative numbers."});
            }
            details[nutrientName] = numericValue;
        }

        if (!["local","usda"].includes(source)
            || !Number.isFinite(quantity) || quantity < 1 || quantity > 50000
            || !Number.isFinite(portionAmount) || portionAmount <= 0 || portionAmount > 10000
            || portionLabel.length < 1 || portionLabel.length > 100
            || foodName.length > 200) {
            return res.status(400).send({message:"Food tracking details are invalid."});
        }

        let foodId;
        let savedFoodName = foodName;
        if (source === "local") {
            if (!mongoose.isValidObjectId(trackData.foodId)) {
                return res.status(400).send({message:"A valid local food ID is required."});
            }
            const localFood = await foodModel.findById(trackData.foodId).select("_id name");
            if (!localFood) {
                return res.status(404).send({message:"Food not found"});
            }
            foodId = localFood._id;
            savedFoodName = localFood.name;
        } else if (!/^\d{1,12}$/.test(String(trackData.externalFoodId || "")) || !savedFoodName) {
            return res.status(400).send({message:"A valid USDA food ID and name are required."});
        }

        await trackModel.create({
            userId:user._id,
            foodId,
            foodName:savedFoodName,
            foodSource:source,
            externalFoodId:source === "usda" ? String(trackData.externalFoodId) : undefined,
            portionAmount,
            portionLabel,
            details,
            quantity,
            eatenDate
        });
        return res.status(201).send({message:"Food Added"});
    }
    catch(error){
        console.error(error);
        return res.status(500).send({message:"Error while tracking"});
    }
})


// endpoint to fetch all food eaten by a person
app.get("/track/:userId/:date",verifyToken,async (req,res)=>{
    const { userId:user, date } = req.params;
    const email = getAuthenticatedEmail(req,res);
    if (!email) return;
    if (!isValidDateOnly(date)) {
        return res.status(400).send({message:"Date must be a valid YYYY-MM-DD date"});
    }
    if (!mongoose.isValidObjectId(user)) {
        return res.status(400).send({message:"A valid user ID is required."});
    }

    const hasDateRange = req.query.startAt !== undefined || req.query.endAt !== undefined;
    const dateRange = parseFoodLogDateRange(req.query.startAt, req.query.endAt);
    if (hasDateRange && !dateRange) {
        return res.status(400).send({message:"Food history range must be a valid local-day range"});
    }

    try{
        const authenticatedUser = await findUserByEmail(email).select("_id");
        if (!authenticatedUser) {
            return res.status(404).send({message:"User not found"});
        }
        if (String(authenticatedUser._id) !== user) {
            return res.status(403).send({message:"You can only view your own food history."});
        }

        const dateFilters = dateRange
            ? [
                {eatenDate:date},
                {createdAt:{$gte:dateRange.start,$lt:dateRange.end}}
            ]
            : [{eatenDate:{$in:getFoodLogDateVariants(date)}}];
        let foods = await trackModel.find({
            userId:authenticatedUser._id,
            $or:dateFilters
        })
                                    .populate('foodId')
        return res.send(foods);
    }
    catch(error){
        console.error(error);
        return res.status(500).send({message:"Error while tracking user data"});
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

async function getAuthenticatedUser(req,res) {
    const email = getAuthenticatedEmail(req,res);
    if (!email) return null;

    const user = await findUserByEmail(email).select("_id name following");
    if (!user) {
        res.status(404).send({message:"User not found"});
        return null;
    }

    return user;
}

function addDaysToDate(date,days) {
    const result = new Date(`${date}T00:00:00.000Z`);
    result.setUTCDate(result.getUTCDate() + days);
    return result.toISOString().slice(0,10);
}

app.get("/plans/active",verifyToken,async (req,res) => {
    try {
        const user = await getAuthenticatedUser(req,res);
        if (!user) return;

        const today = getFoodLogDate();
        const plan = await nutritionPlanModel.findOne({
            userId:user._id,
            isActive:true,
            endDate:{$gte:today}
        }).sort({createdAt:-1});
        return res.send({plan});
    } catch (error) {
        console.error(error);
        return res.status(500).send({message:"Could not load your nutrition plan."});
    }
});

app.post("/plans",verifyToken,async (req,res) => {
    const input = validatePlanInput(req.body);
    if (input.error) {
        return res.status(400).send({message:input.error});
    }

    try {
        const user = await getAuthenticatedUser(req,res);
        if (!user) return;

        const startDate = getFoodLogDate();
        const endDate = addDaysToDate(startDate,input.value.durationDays - 1);
        const targets = calculateNutritionTargets(input.value);

        await nutritionPlanModel.updateMany(
            {userId:user._id,isActive:true},
            {$set:{isActive:false}}
        );
        const plan = await nutritionPlanModel.create({
            ...input.value,
            userId:user._id,
            startDate,
            endDate,
            targets,
            checkIns:[{date:startDate,weightKg:input.value.currentWeightKg}]
        });
        return res.status(201).send({plan});
    } catch (error) {
        console.error(error);
        return res.status(500).send({message:"Could not create your nutrition plan."});
    }
});

app.post("/plans/:planId/checkins",verifyToken,async (req,res) => {
    const { planId } = req.params;
    if (!mongoose.isValidObjectId(planId)) {
        return res.status(400).send({message:"A valid plan ID is required."});
    }

    const weightKg = Number(req.body?.weightKg);
    const date = req.body?.date ?? getFoodLogDate();
    if (!Number.isFinite(weightKg) || weightKg < 30 || weightKg > 350) {
        return res.status(400).send({message:"Weight must be between 30 and 350 kg."});
    }
    if (!isValidDateOnly(date)) {
        return res.status(400).send({message:"Check-in date must be a valid YYYY-MM-DD date."});
    }

    try {
        const user = await getAuthenticatedUser(req,res);
        if (!user) return;

        const plan = await nutritionPlanModel.findOne({
            _id:planId,
            userId:user._id,
            isActive:true
        });
        if (!plan) {
            return res.status(404).send({message:"Active nutrition plan not found."});
        }
        if (date < plan.startDate || date > plan.endDate || date > getFoodLogDate()) {
            return res.status(400).send({message:"Check-in date must be within your plan and cannot be in the future."});
        }

        const existingIndex = plan.checkIns.findIndex((checkIn) => checkIn.date === date);
        if (existingIndex === -1) {
            plan.checkIns.push({date,weightKg});
        } else {
            plan.checkIns[existingIndex].weightKg = weightKg;
        }
        await plan.save();
        return res.send({plan});
    } catch (error) {
        console.error(error);
        return res.status(500).send({message:"Could not save your progress check-in."});
    }
});

app.put("/plans/:planId/targets",verifyToken,async (req,res) => {
    const { planId } = req.params;
    if (!mongoose.isValidObjectId(planId)) {
        return res.status(400).send({message:"A valid plan ID is required."});
    }

    try {
        const user = await getAuthenticatedUser(req,res);
        if (!user) return;

        const plan = await nutritionPlanModel.findOne({
            _id:planId,
            userId:user._id,
            isActive:true
        });
        if (!plan) {
            return res.status(404).send({message:"Active nutrition plan not found."});
        }

        const validation = validateTargetAdjustments(req.body,plan);
        if (validation.error) {
            return res.status(400).send({message:validation.error});
        }
        plan.targets.calories = validation.value.calories;
        plan.targets.protein = validation.value.protein;
        plan.targets.carbohydrates = validation.value.carbohydrates;
        plan.targets.fat = validation.value.fat;
        await plan.save();
        return res.send({plan});
    } catch (error) {
        console.error(error);
        return res.status(500).send({message:"Could not update your daily nutrition targets."});
    }
});

app.get("/blogs",verifyToken,async (req,res) => {
    try {
        const user = await getAuthenticatedUser(req,res);
        if (!user) return;

        const isFollowingFeed = req.query.scope === "following";
        const authorIds = (user.following || []).map((id) => id);
        const filter = isFollowingFeed ? {authorId:{$in:authorIds}} : {};
        const blogs = await blogModel.find(filter)
            .sort({createdAt:-1})
            .limit(50)
            .lean();
        return res.send(blogs.map((blog) => serializeBlog(blog,user._id,user.following)));
    } catch (error) {
        console.error(error);
        return res.status(500).send({message:"Could not load community posts."});
    }
});

app.post("/blogs",verifyToken,handleBlogMediaUpload,async (req,res) => {
    const mediaFiles = req.files || [];
    const input = normalizePostInput(req.body,mediaFiles.length > 0);
    if (input.error) {
        return res.status(400).send({message:input.error});
    }
    if (mediaFiles.length && !isCloudinaryConfigured()) {
        return res.status(503).send({message:"Photo and video uploads are not configured."});
    }

    const uploadedMedia = [];
    try {
        const user = await getAuthenticatedUser(req,res);
        if (!user) return;

        for (const file of mediaFiles) {
            uploadedMedia.push(await uploadBlogMedia(
                file.buffer,
                getBlogMediaResourceType(file.mimetype)
            ));
        }

        const blog = await blogModel.create({
            ...input.value,
            media:uploadedMedia,
            authorId:user._id,
            authorName:user.name
        });
        return res.status(201).send(serializeBlog(blog,user._id,user.following));
    } catch (error) {
        await Promise.all(uploadedMedia.map(async (media) => {
            try {
                await deleteBlogMedia(media);
            } catch (cleanupError) {
                console.error("Could not clean up an unused post attachment",cleanupError);
            }
        }));
        console.error(error);
        return res.status(500).send({message:"Could not publish your post."});
    }
});

app.post("/users/:userId/follow",verifyToken,async (req,res) => {
    const { userId } = req.params;
    if (!mongoose.isValidObjectId(userId)) {
        return res.status(400).send({message:"A valid creator ID is required."});
    }

    try {
        const currentUser = await getAuthenticatedUser(req,res);
        if (!currentUser) return;
        if (String(currentUser._id) === userId) {
            return res.status(400).send({message:"You cannot follow your own account."});
        }

        const creator = await userModel.findById(userId).select("_id");
        if (!creator) {
            return res.status(404).send({message:"Creator not found."});
        }

        await userModel.updateOne(
            {_id:currentUser._id},
            {$addToSet:{following:creator._id}}
        );
        return res.send({isFollowing:true});
    } catch (error) {
        console.error(error);
        return res.status(500).send({message:"Could not follow this creator."});
    }
});

app.delete("/users/:userId/follow",verifyToken,async (req,res) => {
    const { userId } = req.params;
    if (!mongoose.isValidObjectId(userId)) {
        return res.status(400).send({message:"A valid creator ID is required."});
    }

    try {
        const currentUser = await getAuthenticatedUser(req,res);
        if (!currentUser) return;
        await userModel.updateOne(
            {_id:currentUser._id},
            {$pull:{following:userId}}
        );
        return res.send({isFollowing:false});
    } catch (error) {
        console.error(error);
        return res.status(500).send({message:"Could not unfollow this creator."});
    }
});

app.post("/blogs/:blogId/upvote",verifyToken,async (req,res) => {
    const { blogId } = req.params;
    if (!mongoose.isValidObjectId(blogId)) {
        return res.status(400).send({message:"A valid post ID is required."});
    }

    try {
        const user = await getAuthenticatedUser(req,res);
        if (!user) return;

        const blog = await blogModel.findById(blogId).select("_id upvotes");
        if (!blog) {
            return res.status(404).send({message:"Post not found."});
        }

        const alreadyUpvoted = blog.upvotes.some((voterId) => voterId.equals(user._id));
        const update = alreadyUpvoted
            ? {$pull:{upvotes:user._id}}
            : {$addToSet:{upvotes:user._id}};
        const updatedBlog = await blogModel.findByIdAndUpdate(blogId,update,{new:true});
        return res.send(serializeBlog(updatedBlog,user._id,user.following));
    } catch (error) {
        console.error(error);
        return res.status(500).send({message:"Could not update your upvote."});
    }
});

app.post("/blogs/:blogId/comments",verifyToken,async (req,res) => {
    const { blogId } = req.params;
    if (!mongoose.isValidObjectId(blogId)) {
        return res.status(400).send({message:"A valid post ID is required."});
    }
    const input = normalizeCommentInput(req.body);
    if (input.error) {
        return res.status(400).send({message:input.error});
    }

    try {
        const user = await getAuthenticatedUser(req,res);
        if (!user) return;

        const blog = await blogModel.findById(blogId);
        if (!blog) {
            return res.status(404).send({message:"Post not found."});
        }
        blog.comments.push({
            ...input.value,
            userId:user._id,
            authorName:user.name
        });
        await blog.save();
        return res.status(201).send(serializeBlog(blog,user._id,user.following));
    } catch (error) {
        console.error(error);
        return res.status(500).send({message:"Could not add your comment."});
    }
});

app.put("/profile/avatar",verifyToken,async (req,res) => {
    const email = getAuthenticatedEmail(req,res);
    if (!email) return;

    const avatarId = req.body?.avatarId;
    if (!isAvatarId(avatarId)) {
        return res.status(400).send({message:"Choose a valid built-in avatar."});
    }

    try {
        const user = await findUserByEmail(email);
        if (!user) {
            return res.status(404).send({message:"User not found"});
        }

        const previousPublicId = user.profileImagePublicId;
        user.profileImageUrl = null;
        user.profileImagePublicId = null;
        user.profilePictureSource = "avatar";
        user.avatarId = avatarId;
        await user.save();

        if (previousPublicId && isCloudinaryConfigured()) {
            try {
                await deleteProfileImage(previousPublicId);
            } catch (error) {
                console.error("Could not remove the previous profile picture from Cloudinary",error);
            }
        }
        return res.send(getProfilePictureData(user));
    } catch (error) {
        console.error(error);
        return res.status(500).send({message:"Unable to update your avatar"});
    }
});

app.post(
    "/profile/avatar/upload",
    verifyToken,
    (req,res,next) => {
        if (!isCloudinaryConfigured()) {
            return res.status(503).send({message:"Profile picture uploads are not configured"});
        }
        next();
    },
    handleProfileImageUpload,
    async (req,res) => {
        const email = getAuthenticatedEmail(req,res);
        if (!email) return;

        let uploadedImage;
        try {
            const user = await findUserByEmail(email);
            if (!user) {
                return res.status(404).send({message:"User not found"});
            }

            const previousPublicId = user.profileImagePublicId;
            uploadedImage = await uploadProfileImage(req.file.buffer);
            user.profileImageUrl = uploadedImage.url;
            user.profileImagePublicId = uploadedImage.publicId;
            user.profilePictureSource = "upload";
            await user.save();

            if (previousPublicId && previousPublicId !== uploadedImage.publicId) {
                try {
                    await deleteProfileImage(previousPublicId);
                } catch (error) {
                    console.error("Could not remove the previous profile picture from Cloudinary",error);
                }
            }
            return res.send(getProfilePictureData(user));
        } catch (error) {
            if (uploadedImage?.publicId) {
                try {
                    await deleteProfileImage(uploadedImage.publicId);
                } catch (cleanupError) {
                    console.error("Could not clean up an unused profile picture",cleanupError);
                }
            }
            console.error(error);
            return res.status(502).send({message:"Unable to upload your profile picture"});
        }
    }
);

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

app.get('/',(req,res,next)=>{
    res.status(200).json({
      message:'Nutrify API is running'
    })
})

app.use((req,res) => {
    res.status(404).send({message:"Endpoint not found."});
});

app.use((error,req,res,next) => {
    if (res.headersSent) return next(error);

    const status = error.type === "entity.parse.failed"
        ? 400
        : error.status === 413
            ? 413
            : 500;
    if (status === 500) console.error(error);
    const message = status === 400
        ? "Request body contains invalid JSON."
        : status === 413
            ? "Request body is too large."
            : "Internal server error.";
    return res.status(status).send({message});
});

if (require.main === module) {
    app.listen(8000,()=>{
        console.log("Connection Established")
    })
}

module.exports = app;
