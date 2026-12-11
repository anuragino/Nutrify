const mongoose = require('mongoose')

const waterSchema = mongoose.Schema({
    userId:{
        type:mongoose.Schema.Types.ObjectId,
        ref:'users',
        required:true
    },
    amountMl:{
        type:Number,
        required:true,
        min:1,
        validate:{
            validator:Number.isSafeInteger,
            message:"Amount must be a positive whole number of milliliters"
        }
    },
    // Keep a calendar date separate from timestamps so local-day totals never shift by timezone.
    logDate:{
        type:String,
        required:true,
        match:/^\d{4}-\d{2}-\d{2}$/
    }
},{timestamps:true});

waterSchema.index({userId:1,logDate:1,createdAt:-1});

module.exports = mongoose.model('waterlogs',waterSchema);
