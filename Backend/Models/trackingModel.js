const mongoose = require('mongoose')
const { getFoodLogDate } = require("../utils/foodDate")

// Schema
const trackSchema = mongoose.Schema({
    userId:{
        type : mongoose.Schema.Types.ObjectId,
        ref : 'users',
        required:true
    },
    foodId:{
        type : mongoose.Schema.Types.ObjectId,
        ref : 'foods',
        required:false
    },
    details:{
        calories:Number,
        protein:Number,
        carbohydrates:Number,
        fat:Number,
        fiber:Number,
        sugars:Number,
        sodium:Number,
        potassium:Number,
        calcium:Number,
        iron:Number,
        vitaminC:Number,
        vitaminD:Number
    },
    foodName:{
        type:String,
        trim:true,
        maxlength:200
    },
    foodSource:{
        type:String,
        enum:["local","usda"],
        default:"local",
        required:true
    },
    externalFoodId:{
        type:String,
        trim:true
    },
    portionAmount:{
        type:Number,
        min:0.01,
        max:10000
    },
    portionLabel:{
        type:String,
        trim:true,
        maxlength:100
    },
    eatenDate:{
        type:String,
        default: getFoodLogDate
    },
    quantity:{
        type:Number,
        min:1,
        max:50000,
        required:true
    }
},{timestamps:true});

// Model
const trackModel  = mongoose.model('trackings',trackSchema);

module.exports = trackModel;