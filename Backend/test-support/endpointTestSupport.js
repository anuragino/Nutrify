const mongoose = require("mongoose");
const { once } = require("node:events");
const { createAuthToken } = require("../utils/jwt");

process.env.NODE_ENV = "test";
process.env.secretKey = "endpoint-test-secret";
process.env.GOOGLE_CLIENT_ID = "endpoint-test-google-client";
process.env.GEMINI_API_KEY = "endpoint-test-gemini-key";
process.env.CLOUDINARY_CLOUD_NAME = "endpoint-test-cloud";
process.env.CLOUDINARY_API_KEY = "endpoint-test-key";
process.env.CLOUDINARY_API_SECRET = "endpoint-test-secret";

const serviceState = {
  sendEmailOtp: async () => {},
  verifyGoogleToken: async () => ({
    getPayload: () => ({
      sub: "google-account-id",
      email: "rachna@example.com",
      email_verified: true,
      name: "Rachna Rao",
      picture: "https://lh3.googleusercontent.com/profile-photo",
    }),
  }),
  searchFoods: async () => [],
  getFoodDetails: async () => ({ source: "usda", externalId: "12345", nutrition: {} }),
  identifyFoodsFromImage: async () => [],
  cloudinaryConfigured: true,
  uploadBlogMedia: async () => ({
    url: "https://cdn.example.test/post.jpg",
    publicId: "test/post",
    resourceType: "image",
    format: "jpg",
    width: 100,
    height: 100,
    duration: null,
  }),
  deleteBlogMedia: async () => {},
  uploadProfileImage: async () => ({
    url: "https://cdn.example.test/avatar.jpg",
    publicId: "test/avatar",
  }),
  deleteProfileImage: async () => {},
};

function resetEndpointState() {
  process.env.NODE_ENV = "test";
  process.env.secretKey = "endpoint-test-secret";
  process.env.GOOGLE_CLIENT_ID = "endpoint-test-google-client";
  process.env.GEMINI_API_KEY = "endpoint-test-gemini-key";
  process.env.CLOUDINARY_CLOUD_NAME = "endpoint-test-cloud";
  process.env.CLOUDINARY_API_KEY = "endpoint-test-key";
  process.env.CLOUDINARY_API_SECRET = "endpoint-test-secret";
  serviceState.sendEmailOtp = async () => {};
  serviceState.verifyGoogleToken = async () => ({
    getPayload: () => ({
      sub: "google-account-id",
      email: "rachna@example.com",
      email_verified: true,
      name: "Rachna Rao",
      picture: "https://lh3.googleusercontent.com/profile-photo",
    }),
  });
  serviceState.searchFoods = async () => [];
  serviceState.getFoodDetails = async () => ({ source: "usda", externalId: "12345", nutrition: {} });
  serviceState.identifyFoodsFromImage = async () => [];
  serviceState.cloudinaryConfigured = true;
  serviceState.uploadBlogMedia = async () => ({
    url: "https://cdn.example.test/post.jpg",
    publicId: "test/post",
    resourceType: "image",
    format: "jpg",
    width: 100,
    height: 100,
    duration: null,
  });
  serviceState.deleteBlogMedia = async () => {};
  serviceState.uploadProfileImage = async () => ({
    url: "https://cdn.example.test/avatar.jpg",
    publicId: "test/avatar",
  });
  serviceState.deleteProfileImage = async () => {};
}

const emailService = require("../utils/email");
const googleAuth = require("google-auth-library");
const usdaService = require("../utils/usdaFoodData");
const visionService = require("../utils/geminiFoodVision");
const cloudinaryService = require("../utils/cloudinary");

emailService.sendEmailOtp = (...args) => serviceState.sendEmailOtp(...args);
googleAuth.OAuth2Client.prototype.verifyIdToken = (...args) => serviceState.verifyGoogleToken(...args);
usdaService.searchFoods = (...args) => serviceState.searchFoods(...args);
usdaService.getFoodDetails = (...args) => serviceState.getFoodDetails(...args);
visionService.identifyFoodsFromImage = (...args) => serviceState.identifyFoodsFromImage(...args);
cloudinaryService.isCloudinaryConfigured = () => serviceState.cloudinaryConfigured;
cloudinaryService.uploadBlogMedia = (...args) => serviceState.uploadBlogMedia(...args);
cloudinaryService.deleteBlogMedia = (...args) => serviceState.deleteBlogMedia(...args);
cloudinaryService.uploadProfileImage = (...args) => serviceState.uploadProfileImage(...args);
cloudinaryService.deleteProfileImage = (...args) => serviceState.deleteProfileImage(...args);

const app = require("../index");
const userModel = require("../Models/userModel");
const emailOtpModel = require("../Models/emailOtpModel");
const foodModel = require("../Models/foodModel");
const trackModel = require("../Models/trackingModel");
const waterModel = require("../Models/waterModel");
const blogModel = require("../Models/blogModel");
const nutritionPlanModel = require("../Models/nutritionPlanModel");

const SECRET = process.env.secretKey;
const EMAIL = "rachna@example.com";
const OTHER_EMAIL = "creator@example.com";
const USER_ID = new mongoose.Types.ObjectId();
const CREATOR_ID = new mongoose.Types.ObjectId();
const FOOD_ID = new mongoose.Types.ObjectId();
const BLOG_ID = new mongoose.Types.ObjectId();
const PLAN_ID = new mongoose.Types.ObjectId();
const TOKEN = createAuthToken({ email: EMAIL }, SECRET);
const IMAGE_JPEG = Buffer.from([0xff, 0xd8, 0xff, 0x00]);
const USER = {
  _id: USER_ID,
  email: EMAIL,
  name: "Rachna Rao",
  password: "hashed-password",
  age: 30,
  following: [],
  emailVerified: true,
  avatarId: "leaf",
  profileImageUrl: null,
  profileImagePublicId: null,
  profilePictureSource: "avatar",
  save: async function save() {},
};
const CREATOR = { _id: CREATOR_ID, email: OTHER_EMAIL, name: "Creator" };
const FOOD = {
  _id: FOOD_ID,
  name: "Apple",
  imageUrl: "https://example.test/apple.jpg",
  calories: 52,
  protein: 0.3,
  carbohydrates: 14,
  fat: 0.2,
  fiber: 2.4,
};
const BLOG = {
  _id: BLOG_ID,
  authorId: CREATOR_ID,
  authorName: "Creator",
  title: "A useful nutrition story",
  content: "A sufficiently long story about food and nutrition.",
  media: [],
  upvotes: [],
  comments: [],
  createdAt: new Date("2026-01-01T00:00:00.000Z"),
  save: async function save() {},
};

function query(value) {
  const result = Promise.resolve(value);
  for (const method of ["collation", "select", "populate", "sort", "limit", "lean"]) {
    result[method] = () => result;
  }
  return result;
}

function createMockContext(t) {
  const data = {
    user: USER,
    creator: CREATOR,
    food: FOOD,
    foods: [FOOD],
    trackEntries: [],
    waterEntries: [],
    blog: BLOG,
    blogs: [BLOG],
    plan: null,
    otp: null,
  };
  const handlers = {};
  const calls = [];
  const models = [
    ["user", userModel, ["findOne", "findById", "create", "updateOne", "findOneAndUpdate"]],
    ["emailOtp", emailOtpModel, ["findOne", "findOneAndUpdate", "updateOne", "findOneAndDelete", "deleteOne"]],
    ["food", foodModel, ["find", "findById"]],
    ["track", trackModel, ["find", "create"]],
    ["water", waterModel, ["find", "create"]],
    ["blog", blogModel, ["find", "create", "findById", "findByIdAndUpdate"]],
    ["plan", nutritionPlanModel, ["findOne", "updateMany", "create"]],
  ];

  const defaults = {
    "user.findOne": () => query(data.user),
    "user.findById": () => query(data.creator),
    "user.create": async (fields) => ({ ...fields, _id: USER_ID, save: async function save() {} }),
    "user.updateOne": async () => ({ modifiedCount: 1 }),
    "user.findOneAndUpdate": () => query(data.user),
    "emailOtp.findOne": () => query(data.otp),
    "emailOtp.findOneAndUpdate": () => query(data.otp),
    "emailOtp.updateOne": async () => ({ modifiedCount: 1 }),
    "emailOtp.findOneAndDelete": () => query(data.otp),
    "emailOtp.deleteOne": async () => ({ deletedCount: 1 }),
    "food.find": () => query(data.foods),
    "food.findById": () => query(data.food),
    "track.find": () => query(data.trackEntries),
    "track.create": async (entry) => entry,
    "water.find": () => query(data.waterEntries),
    "water.create": async (entry) => ({ _id: new mongoose.Types.ObjectId(), ...entry }),
    "blog.find": () => query(data.blogs),
    "blog.create": async (fields) => ({ ...fields, _id: BLOG_ID, createdAt: new Date(), save: async function save() {} }),
    "blog.findById": () => query(data.blog),
    "blog.findByIdAndUpdate": () => query(data.blog),
    "plan.findOne": () => query(data.plan),
    "plan.updateMany": async () => ({ modifiedCount: 1 }),
    "plan.create": async (fields) => ({ ...fields, _id: PLAN_ID, save: async function save() {} }),
  };

  for (const [modelName, model, methodNames] of models) {
    for (const methodName of methodNames) {
      t.mock.method(model, methodName, (...args) => {
        const key = `${modelName}.${methodName}`;
        calls.push({ key, args });
        const handler = handlers[key];
        return handler ? handler(...args) : defaults[key](...args);
      });
    }
  }
  t.mock.method(console, "log", () => {});
  t.mock.method(console, "error", () => {});

  return { data, handlers, calls };
}

let server;
let origin;

async function startServer() {
  if (server) return;
  server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  origin = `http://127.0.0.1:${server.address().port}`;
}

async function stopServer() {
  if (!server) return;
  const activeServer = server;
  server = null;
  await new Promise((resolve, reject) => {
    activeServer.close((error) => (error ? reject(error) : resolve()));
  });
}

async function request(method, path, options = {}) {
  const headers = new Headers(options.headers || {});
  if (options.auth !== false) headers.set("Authorization", `Bearer ${options.token || TOKEN}`);

  let body;
  if (options.form) {
    body = new FormData();
    for (const [name, value] of Object.entries(options.form.fields || {})) {
      body.append(name, String(value));
    }
    for (const file of options.form.files || []) {
      body.append(file.field || "media", new Blob([file.buffer], { type: file.type }), file.name || "upload");
    }
  } else if (options.body !== undefined) {
    headers.set("Content-Type", "application/json");
    body = JSON.stringify(options.body);
  } else if (options.raw !== undefined) {
    headers.set("Content-Type", options.contentType || "application/json");
    body = options.raw;
  }

  const response = await fetch(`${origin}${path}`, { method, headers, body });
  const text = await response.text();
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    data = text;
  }
  return { response, data };
}

module.exports = {
  BLOG,
  BLOG_ID,
  CREATOR,
  CREATOR_ID,
  EMAIL,
  FOOD,
  FOOD_ID,
  IMAGE_JPEG,
  OTHER_EMAIL,
  PLAN_ID,
  SECRET,
  TOKEN,
  USER,
  USER_ID,
  app,
  createMockContext,
  mongoose,
  query,
  request,
  resetEndpointState,
  serviceState,
  startServer,
  stopServer,
};
