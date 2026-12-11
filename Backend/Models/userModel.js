const mongoose = require('mongoose')
const { AVATAR_IDS } = require("../utils/profilePicture")

// Schema
const userSchema = mongoose.Schema({
    name:{
        type:String,
        required:true
    },
    email:{
        type:String,
        required:true,
        lowercase:true,
        trim:true
    },
    password:{
        type:String,
        // OAuth and email-code accounts can authenticate without a local password.
        required:function () {
            return !this.googleId && !this.emailOtpEnabled;
        }
    },
    googleId:{
        type:String,
        unique:true,
        sparse:true
    },
    emailVerified:{
        type:Boolean,
        default:false
    },
    emailOtpEnabled:{
        type:Boolean,
        default:false
    },
    profileImageUrl:{
        type:String,
        trim:true,
        default:null
    },
    profileImagePublicId:{
        type:String,
        trim:true,
        default:null
    },
    profilePictureSource:{
        type:String,
        enum:["google","upload","avatar"],
        default:null
    },
    avatarId:{
        type:String,
        enum:[...AVATAR_IDS],
        default:"leaf"
    },
    age:{
        type:Number,
        min:[15,'Age must be greater than 15']
    },
    waterGoalMl:{
        type:Number,
        default:2000,
        min:1,
        validate:{
            validator:Number.isSafeInteger,
            message:"Water goal must be a positive whole number of milliliters"
        }
    },
    following:[{
        type:mongoose.Schema.Types.ObjectId,
        ref:"users"
    }]
},{timestamps:true})

// Model 
const userModel = mongoose.model('users',userSchema);

// Export
module.exports = userModel;