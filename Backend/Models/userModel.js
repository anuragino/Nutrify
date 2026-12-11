const mongoose = require('mongoose')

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
    }
},{timestamps:true})

// Model 
const userModel = mongoose.model('users',userSchema);

// Export
module.exports = userModel;