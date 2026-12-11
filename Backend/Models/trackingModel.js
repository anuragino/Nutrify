const mongoose = require('mongoose')
const { getFoodLogDate } = require("../utils/foodDate")

// Schema
const trackSchema = mongoose.Schema({
    userId:{
        type : mongoose.Schema.Types.ObjectId,
        ref : 'users',
        require:true
    },
    foodId:{
        type : mongoose.Schema.Types.ObjectId,
        ref : 'foods',
        require:true
    },
    details:{
        calories:Number,
        protein:Number,
        carbohydrates:Number,
        fat:Number,
        fiber:Number,
       
    },
    eatenDate:{
        type:String,
        default: getFoodLogDate
    },
    quantity:{
        type:Number,
        min:1,
        require:true
    }
},{timestamps:true});

// Model
const trackModel  = mongoose.model('trackings',trackSchema);

module.exports = trackModel;