const { before, beforeEach, after, test } = require("node:test");
const assert = require("node:assert/strict");
const bcrypt = require("bcryptjs");
const {
  BLOG,
  BLOG_ID,
  CREATOR_ID,
  EMAIL,
  FOOD_ID,
  IMAGE_JPEG,
  OTHER_EMAIL,
  PLAN_ID,
  TOKEN,
  USER,
  USER_ID,
  app,
  createMockContext,
  query,
  request,
  resetEndpointState,
  serviceState,
  startServer,
  stopServer,
} = require("../test-support/endpointTestSupport");
const { hashEmailOtp } = require("../utils/emailOtp");
const { createAuthToken } = require("../utils/jwt");

const today = new Date().toISOString().slice(0, 10);
const validPlanInput = {
  age: 30,
  heightCm: 170,
  currentWeightKg: 80,
  targetWeightKg: 75,
  durationDays: 140,
  activityLevel: "moderate",
};

before(startServer);
beforeEach(resetEndpointState);
after(stopServer);

function routeKeys() {
  return app._router.stack.flatMap((layer) => {
    if (!layer.route) return [];
    return Object.keys(layer.route.methods)
      .filter((method) => method !== "_all")
      .map((method) => `${method.toUpperCase()} ${layer.route.path}`);
  });
}

function validOtp(overrides = {}) {
  const code = "123456";
  return {
    _id: "otp-id",
    email: EMAIL,
    purpose: "login",
    codeHash: hashEmailOtp(EMAIL, code, process.env.secretKey),
    codeExpiresAt: new Date(Date.now() + 60_000),
    attempts: 0,
    ...overrides,
  };
}

function activePlan(overrides = {}) {
  return {
    _id: PLAN_ID,
    userId: USER_ID,
    ...validPlanInput,
    startDate: today,
    endDate: "2099-12-31",
    isActive: true,
    targets: {
      calories: 1800,
      protein: 130,
      carbohydrates: 180,
      fat: 60,
      maintenanceCalories: 2100,
    },
    checkIns: [{ date: today, weightKg: 80 }],
    save: async function save() {},
    ...overrides,
  };
}

function assertApiError(result, status) {
  assert.equal(result.response.status, status);
  assert.equal(typeof result.data.message, "string");
  assert.ok(result.data.message.length > 0);
}

test("registers the full documented HTTP endpoint inventory", () => {
  const actual = new Set(routeKeys());
  const expected = [
    "POST /register",
    "POST /login",
    "POST /auth/google",
    "POST /auth/email-otp/request",
    "POST /auth/email-otp/register/request",
    "POST /auth/email-otp/verify",
    "POST /auth/email-otp/register/verify",
    "GET /foods",
    "GET /foods/usda/search",
    "GET /foods/usda/:fdcId",
    "POST /foods/identify",
    "GET /foods/:name",
    "POST /track",
    "GET /track/:userId/:date",
    "GET /plans/active",
    "POST /plans",
    "POST /plans/:planId/checkins",
    "PUT /plans/:planId/targets",
    "GET /blogs",
    "POST /blogs",
    "POST /users/:userId/follow",
    "DELETE /users/:userId/follow",
    "POST /blogs/:blogId/upvote",
    "POST /blogs/:blogId/comments",
    "PUT /profile/avatar",
    "POST /profile/avatar/upload",
    "GET /water/goal",
    "PUT /water/goal",
    "GET /water/:date",
    "POST /water",
    "GET /",
  ];
  assert.deepEqual([...actual].sort(), [...expected].sort());
});

test("every protected endpoint rejects missing and invalid bearer tokens before route handling", async (t) => {
  const protectedRoutes = [
    ["GET", "/foods"],
    ["GET", "/foods/usda/search?q=apple"],
    ["GET", "/foods/usda/12345"],
    ["POST", "/foods/identify"],
    ["GET", "/foods/apple"],
    ["POST", "/track"],
    ["GET", `/track/${USER_ID}/${today}`],
    ["GET", "/plans/active"],
    ["POST", "/plans"],
    ["POST", `/plans/${PLAN_ID}/checkins`],
    ["PUT", `/plans/${PLAN_ID}/targets`],
    ["GET", "/blogs"],
    ["POST", "/blogs"],
    ["POST", `/users/${CREATOR_ID}/follow`],
    ["DELETE", `/users/${CREATOR_ID}/follow`],
    ["POST", `/blogs/${BLOG_ID}/upvote`],
    ["POST", `/blogs/${BLOG_ID}/comments`],
    ["PUT", "/profile/avatar"],
    ["POST", "/profile/avatar/upload"],
    ["GET", "/water/goal"],
    ["PUT", "/water/goal"],
    ["GET", `/water/${today}`],
    ["POST", "/water"],
  ];
  createMockContext(t);

  for (const [method, path] of protectedRoutes) {
    const missing = await request(method, path, { auth: false });
    assertApiError(missing, 401);
    const invalid = await request(method, path, { token: "not-a-valid-token" });
    assertApiError(invalid, 403);
    const wrongScheme = await request(method, path, {
      auth: false,
      headers: { Authorization: `Basic ${TOKEN}` },
    });
    assertApiError(wrongScheme, 401);
  }

  assertApiError(await request("GET", "/water/goal", {
    token: createAuthToken({}, process.env.secretKey),
  }), 403);
  delete process.env.secretKey;
  assertApiError(await request("GET", "/foods"), 500);
  process.env.secretKey = "endpoint-test-secret";
});

test("register validates input, normalizes email, hashes passwords, and handles duplicate races", async (t) => {
  const db = createMockContext(t);
  db.handlers["user.findOne"] = () => query(null);
  let created;
  const result = await request("POST", "/register", {
    auth: false,
    body: { name: " Rachna Rao ", email: " RACHNA@Example.COM ", password: "passphrase", age: "30" },
  });
  assert.equal(result.response.status, 201);
  assert.equal(result.data.message, "User Registered");
  assert.equal(db.calls.find((call) => call.key === "user.create").args[0].email, EMAIL);

  db.handlers["user.create"] = async (input) => {
    created = input;
    return { ...input, _id: USER_ID };
  };
  const invalid = await request("POST", "/register", {
    auth: false,
    body: { name: " ", email: "bad", password: "" },
  });
  assertApiError(invalid, 400);
  const badAge = await request("POST", "/register", {
    auth: false,
    body: { name: "Rachna", email: EMAIL, password: "passphrase", age: 14 },
  });
  assertApiError(badAge, 400);

  db.handlers["user.findOne"] = () => query(USER);
  const duplicate = await request("POST", "/register", {
    auth: false,
    body: { name: "Rachna", email: EMAIL, password: "passphrase" },
  });
  assertApiError(duplicate, 409);

  db.handlers["user.findOne"] = () => query(null);
  db.handlers["user.create"] = async (input) => {
    created = input;
    return { ...input, _id: USER_ID };
  };
  await request("POST", "/register", {
    auth: false,
    body: { name: "Rachna", email: EMAIL, password: "passphrase" },
  });
  assert.notEqual(created.password, "passphrase");
  assert.equal(await bcrypt.compare("passphrase", created.password), true);

  db.handlers["user.create"] = async () => {
    throw { code: 11000 };
  };
  const duplicateRace = await request("POST", "/register", {
    auth: false,
    body: { name: "Rachna", email: EMAIL, password: "passphrase" },
  });
  assertApiError(duplicateRace, 409);
});

test("login covers malformed, missing, passwordless, incorrect, successful, and database-error cases", async (t) => {
  const db = createMockContext(t);
  const invalid = await request("POST", "/login", { auth: false, body: { email: "bad", password: 5 } });
  assertApiError(invalid, 400);

  db.handlers["user.findOne"] = () => query(null);
  assertApiError(await request("POST", "/login", {
    auth: false,
    body: { email: EMAIL, password: "x" },
  }), 404);

  db.handlers["user.findOne"] = () => query({ ...USER, password: null });
  assertApiError(await request("POST", "/login", {
    auth: false,
    body: { email: EMAIL, password: "x" },
  }), 403);

  const password = await bcrypt.hash("correct", 4);
  db.handlers["user.findOne"] = () => query({ ...USER, password });
  assertApiError(await request("POST", "/login", {
    auth: false,
    body: { email: EMAIL, password: "wrong" },
  }), 403);
  const success = await request("POST", "/login", {
    auth: false,
    body: { email: EMAIL.toUpperCase(), password: "correct" },
  });
  assert.equal(success.response.status, 200);
  assert.equal(success.data.name, USER.name);
  assert.equal(typeof success.data.token, "string");

  db.handlers["user.findOne"] = () => {
    throw new Error("database down");
  };
  assertApiError(await request("POST", "/login", {
    auth: false,
    body: { email: EMAIL, password: "correct" },
  }), 500);
});

test("Google sign-in validates configuration and claims, then creates a normalized session", async (t) => {
  const db = createMockContext(t);
  const credentialMissing = await request("POST", "/auth/google", { auth: false, body: {} });
  assertApiError(credentialMissing, 400);

  delete process.env.GOOGLE_CLIENT_ID;
  assertApiError(await request("POST", "/auth/google", {
    auth: false,
    body: { credential: "signed-token" },
  }), 500);
  process.env.GOOGLE_CLIENT_ID = "endpoint-test-google-client";

  serviceState.verifyGoogleToken = async () => {
    throw new Error("invalid id token");
  };
  assertApiError(await request("POST", "/auth/google", {
    auth: false,
    body: { credential: "signed-token" },
  }), 401);
  serviceState.verifyGoogleToken = async () => ({
    getPayload: () => ({ sub: "subject", email: EMAIL, email_verified: false }),
  });
  assertApiError(await request("POST", "/auth/google", {
    auth: false,
    body: { credential: "signed-token" },
  }), 401);

  serviceState.verifyGoogleToken = async () => ({
    getPayload: () => ({
      sub: "new-google-account",
      email: " RACHNA@Example.COM ",
      email_verified: true,
      name: "Rachna Rao",
      picture: "https://lh3.googleusercontent.com/photo",
    }),
  });
  db.handlers["user.findOne"] = () => query(null);
  const result = await request("POST", "/auth/google", {
    auth: false,
    body: { credential: "signed-token" },
  });
  assert.equal(result.response.status, 200);
  assert.equal(result.data.profileImageUrl, "https://lh3.googleusercontent.com/photo");
  assert.equal(typeof result.data.token, "string");

  db.handlers["user.findOne"] = (filter) => query(
    filter.googleId ? null : { ...USER, googleId: "different-google-account" }
  );
  assertApiError(await request("POST", "/auth/google", {
    auth: false,
    body: { credential: "signed-token" },
  }), 409);

  const linkedUser = { ...USER, googleId: undefined, save: async function save() {} };
  db.handlers["user.findOne"] = (filter) => query(filter.googleId ? null : linkedUser);
  const linked = await request("POST", "/auth/google", {
    auth: false,
    body: { credential: "signed-token" },
  });
  assert.equal(linked.response.status, 200);
  assert.equal(linkedUser.googleId, "new-google-account");
  assert.equal(linkedUser.profilePictureSource, "avatar");
});

test("email OTP requests are generic, validated, throttled, and explicit on delivery failure", async (t) => {
  const db = createMockContext(t);
  const invalid = await request("POST", "/auth/email-otp/request", {
    auth: false,
    body: { email: "bad" },
  });
  assertApiError(invalid, 400);

  delete process.env.secretKey;
  assertApiError(await request("POST", "/auth/email-otp/request", {
    auth: false,
    body: { email: EMAIL },
  }), 500);
  process.env.secretKey = "endpoint-test-secret";

  let sentCode;
  serviceState.sendEmailOtp = async (email, code, purpose) => {
    assert.equal(email, EMAIL);
    assert.equal(purpose, "login");
    sentCode = code;
  };
  db.handlers["user.findOne"] = () => query(null);
  const unknownAccount = await request("POST", "/auth/email-otp/request", {
    auth: false,
    body: { email: EMAIL },
  });
  assert.equal(unknownAccount.response.status, 202);
  assert.equal(sentCode, undefined);

  db.handlers["user.findOne"] = () => query(USER);
  db.handlers["emailOtp.findOne"] = () => query(null);
  const requested = await request("POST", "/auth/email-otp/request", {
    auth: false,
    body: { email: EMAIL },
  });
  assert.equal(requested.response.status, 202);
  assert.match(sentCode, /^\d{6}$/);
  const savedOtp = db.calls.find((call) => call.key === "emailOtp.findOneAndUpdate").args[1].$set;
  assert.notEqual(savedOtp.codeHash, sentCode);
  assert.equal(savedOtp.purpose, "login");

  db.handlers["emailOtp.findOne"] = () => query({
    requestWindowStartedAt: new Date(),
    requestCount: 1,
    lastSentAt: new Date(),
  });
  const cooldown = await request("POST", "/auth/email-otp/request", {
    auth: false,
    body: { email: EMAIL },
  });
  assert.equal(cooldown.response.status, 202);

  let sendCount = 0;
  serviceState.sendEmailOtp = async () => {
    sendCount += 1;
  };
  db.handlers["user.findOne"] = () => query(USER);
  db.handlers["emailOtp.findOne"] = () => query({
    requestWindowStartedAt: new Date(Date.now() - 10 * 60_000),
    requestCount: 5,
    lastSentAt: new Date(Date.now() - 2 * 60_000),
  });
  const rateLimited = await request("POST", "/auth/email-otp/request", {
    auth: false,
    body: { email: EMAIL },
  });
  assert.equal(rateLimited.response.status, 202);
  assert.equal(sendCount, 0);

  db.handlers["user.findOne"] = () => query(USER);
  const registeredAddress = await request("POST", "/auth/email-otp/register/request", {
    auth: false,
    body: { email: EMAIL },
  });
  assert.equal(registeredAddress.response.status, 202);
  assert.equal(sendCount, 0);

  serviceState.sendEmailOtp = async () => {
    throw new Error("smtp down");
  };
  db.handlers["user.findOne"] = () => query(null);
  db.handlers["emailOtp.findOne"] = () => query(null);
  assertApiError(await request("POST", "/auth/email-otp/register/request", {
    auth: false,
    body: { email: EMAIL },
  }), 503);
});

test("email OTP login and registration verification enforce expiry, attempts, consumption, and account creation", async (t) => {
  const db = createMockContext(t);
  assertApiError(await request("POST", "/auth/email-otp/verify", {
    auth: false,
    body: { email: EMAIL, code: "12" },
  }), 400);
  db.handlers["emailOtp.findOne"] = () => query(validOtp({ attempts: 5 }));
  assertApiError(await request("POST", "/auth/email-otp/verify", {
    auth: false,
    body: { email: EMAIL, code: "123456" },
  }), 401);

  let incrementedAttempts = false;
  db.handlers["emailOtp.findOne"] = () => query(validOtp());
  db.handlers["emailOtp.updateOne"] = (filter, update) => {
    incrementedAttempts = update.$inc.attempts === 1;
    return Promise.resolve({ modifiedCount: 1 });
  };
  assertApiError(await request("POST", "/auth/email-otp/verify", {
    auth: false,
    body: { email: EMAIL, code: "654321" },
  }), 401);
  assert.equal(incrementedAttempts, true);

  db.handlers["emailOtp.findOne"] = () => query(validOtp({
    codeExpiresAt: new Date(Date.now() - 60_000),
  }));
  incrementedAttempts = false;
  assertApiError(await request("POST", "/auth/email-otp/verify", {
    auth: false,
    body: { email: EMAIL, code: "123456" },
  }), 401);
  assert.equal(incrementedAttempts, false);

  db.handlers["emailOtp.findOne"] = () => query(validOtp());
  db.handlers["emailOtp.findOneAndDelete"] = () => query(validOtp());
  db.handlers["user.findOne"] = () => query({ ...USER, emailVerified: false });
  const login = await request("POST", "/auth/email-otp/verify", {
    auth: false,
    body: { email: EMAIL, code: "123456" },
  });
  assert.equal(login.response.status, 200);
  assert.equal(typeof login.data.token, "string");

  db.handlers["emailOtp.findOne"] = () => query(validOtp());
  db.handlers["emailOtp.findOneAndDelete"] = () => query(null);
  assertApiError(await request("POST", "/auth/email-otp/verify", {
    auth: false,
    body: { email: EMAIL, code: "123456" },
  }), 401);

  db.handlers["emailOtp.findOne"] = () => query(validOtp());
  db.handlers["emailOtp.findOneAndDelete"] = () => query(validOtp());
  db.handlers["user.findOne"] = () => query(null);
  assertApiError(await request("POST", "/auth/email-otp/verify", {
    auth: false,
    body: { email: EMAIL, code: "123456" },
  }), 401);

  db.handlers["emailOtp.findOne"] = () => query(validOtp({
    purpose: "register",
    codeHash: hashEmailOtp(EMAIL, "123456", process.env.secretKey),
  }));
  db.handlers["user.findOne"] = () => query(null);
  db.handlers["emailOtp.findOneAndDelete"] = () => query(validOtp());
  const registration = await request("POST", "/auth/email-otp/register/verify", {
    auth: false,
    body: { name: "Rachna", email: EMAIL, code: "123456", age: 30 },
  });
  assert.equal(registration.response.status, 200);
  assert.equal(registration.data.name, "Rachna");

  assertApiError(await request("POST", "/auth/email-otp/register/verify", {
    auth: false,
    body: { name: "Rachna", email: EMAIL, code: "123456", age: 14 },
  }), 400);

  db.handlers["user.findOne"] = () => query(USER);
  assertApiError(await request("POST", "/auth/email-otp/register/verify", {
    auth: false,
    body: { name: "Rachna", email: EMAIL, code: "123456" },
  }), 409);
});

test("food list and local search return results, escape regex input, and surface validation/database failures", async (t) => {
  const db = createMockContext(t);
  const foods = await request("GET", "/foods");
  assert.equal(foods.response.status, 200);
  assert.equal(foods.data.foods.length, 1);

  let filter;
  db.handlers["food.find"] = (value) => {
    filter = value;
    return query(db.data.foods);
  };
  const search = await request("GET", "/foods/Apple%2E%2A");
  assert.equal(search.response.status, 200);
  assert.equal(filter.name.$regex, "Apple\\.\\*");
  assert.equal(filter.name.$options, "i");

  db.handlers["food.find"] = () => query([]);
  assertApiError(await request("GET", "/foods/unknown-food"), 404);
  assertApiError(await request("GET", `/foods/${"a".repeat(101)}`), 400);
  db.handlers["food.find"] = () => {
    throw new Error("database down");
  };
  assertApiError(await request("GET", "/foods/apple"), 500);
  db.handlers["food.find"] = () => {
    throw new Error("database down");
  };
  assertApiError(await request("GET", "/foods"), 500);
});

test("USDA search and detail endpoints validate IDs, return data, and map upstream failures", async (t) => {
  createMockContext(t);
  assertApiError(await request("GET", "/foods/usda/search?q=a"), 400);
  const foods = [{ source: "usda", externalId: "12345", name: "Apple" }];
  serviceState.searchFoods = async (value) => {
    assert.equal(value, "apple");
    return foods;
  };
  const success = await request("GET", "/foods/usda/search?q=%20apple%20");
  assert.equal(success.response.status, 200);
  assert.deepEqual(success.data.foods, foods);

  serviceState.searchFoods = async () => {
    throw Object.assign(new Error("rate limited"), { code: "USDA_RATE_LIMIT" });
  };
  assertApiError(await request("GET", "/foods/usda/search?q=apple"), 503);
  serviceState.searchFoods = async () => {
    throw Object.assign(new Error("upstream"), { code: "USDA_UPSTREAM_ERROR" });
  };
  assertApiError(await request("GET", "/foods/usda/search?q=apple"), 502);

  assertApiError(await request("GET", "/foods/usda/not-a-number"), 400);
  serviceState.getFoodDetails = async (id) => ({ source: "usda", externalId: id });
  assert.equal((await request("GET", "/foods/usda/12345")).data.food.externalId, "12345");
  serviceState.getFoodDetails = async () => {
    throw Object.assign(new Error("missing key"), { code: "USDA_API_KEY_MISSING" });
  };
  assertApiError(await request("GET", "/foods/usda/12345"), 503);
});

test("photo identification validates uploads and handles configured, successful, and failed recognition", async (t) => {
  createMockContext(t);
  assertApiError(await request("POST", "/foods/identify"), 400);
  const invalidType = await request("POST", "/foods/identify", {
    form: { files: [{ field: "image", type: "text/plain", buffer: Buffer.from("no"), name: "x.txt" }] },
  });
  assertApiError(invalidType, 400);
  const invalidSignature = await request("POST", "/foods/identify", {
    form: { files: [{ field: "image", type: "image/jpeg", buffer: Buffer.from("not jpeg"), name: "x.jpg" }] },
  });
  assertApiError(invalidSignature, 400);
  const oversizedPhoto = Buffer.concat([IMAGE_JPEG, Buffer.alloc(8 * 1024 * 1024)]);
  assertApiError(await request("POST", "/foods/identify", {
    form: { files: [{ field: "image", type: "image/jpeg", buffer: oversizedPhoto }] },
  }), 400);

  delete process.env.GEMINI_API_KEY;
  assertApiError(await request("POST", "/foods/identify", {
    form: { files: [{ field: "image", type: "image/jpeg", buffer: IMAGE_JPEG }] },
  }), 503);
  process.env.GEMINI_API_KEY = "endpoint-test-gemini-key";
  serviceState.identifyFoodsFromImage = async (buffer, mime) => {
    assert.deepEqual(buffer, IMAGE_JPEG);
    assert.equal(mime, "image/jpeg");
    return [{ name: "Apple", confidence: 92, estimatedGrams: 150 }];
  };
  const success = await request("POST", "/foods/identify", {
    form: { files: [{ field: "image", type: "image/jpeg", buffer: IMAGE_JPEG }] },
  });
  assert.equal(success.response.status, 200);
  assert.equal(success.data.foods[0].name, "Apple");
  assert.match(success.data.notice, /estimates/);

  serviceState.identifyFoodsFromImage = async () => {
    throw Object.assign(new Error("rate limited"), { code: "GEMINI_RATE_LIMIT" });
  };
  assertApiError(await request("POST", "/foods/identify", {
    form: { files: [{ field: "image", type: "image/jpeg", buffer: IMAGE_JPEG }] },
  }), 503);
});

test("food tracking validates ownership, nutrient values, dates, local IDs, USDA IDs, and persistence errors", async (t) => {
  const db = createMockContext(t);
  assertApiError(await request("POST", "/track", {
    body: { foodId: "invalid", quantity: 1 },
  }), 400);
  assertApiError(await request("POST", "/track", {
    body: { foodId: FOOD_ID, quantity: 1, eatenDate: "2025-02-29" },
  }), 400);
  assertApiError(await request("POST", "/track", {
    body: { foodId: FOOD_ID, quantity: 1, details: { calories: -1 } },
  }), 400);
  assertApiError(await request("POST", "/track", {
    body: { foodSource: "other", quantity: 1 },
  }), 400);
  assertApiError(await request("POST", "/track", {
    body: { foodSource: "usda", externalFoodId: "not-an-id", foodName: "Apple", quantity: 1 },
  }), 400);
  assertApiError(await request("POST", "/track", {
    body: { foodId: FOOD_ID, quantity: 50001 },
  }), 400);

  let created;
  db.handlers["track.create"] = async (value) => {
    created = value;
    return value;
  };
  const local = await request("POST", "/track", {
    body: {
      foodId: FOOD_ID.toString(),
      quantity: 150,
      eatenDate: "2025-03-01",
      details: { calories: 78, protein: 1.2 },
    },
  });
  assert.equal(local.response.status, 201);
  assert.equal(created.foodName, "Apple");
  assert.equal(created.details.calories, 78);

  const usda = await request("POST", "/track", {
    body: {
      foodSource: "usda",
      externalFoodId: "12345",
      foodName: "Banana",
      quantity: 100,
      portionAmount: 1,
      portionLabel: "medium",
      details: { calories: 89 },
    },
  });
  assert.equal(usda.response.status, 201);
  assert.equal(created.foodSource, "usda");
  assert.equal(created.externalFoodId, "12345");

  db.handlers["track.create"] = async () => {
    throw new Error("database down");
  };
  assertApiError(await request("POST", "/track", {
    body: { foodId: FOOD_ID.toString(), quantity: 1 },
  }), 500);

  db.handlers["user.findOne"] = () => query(null);
  assertApiError(await request("POST", "/track", {
    body: { foodId: FOOD_ID.toString(), quantity: 1 },
  }), 404);
  db.handlers["user.findOne"] = () => query(USER);

  db.handlers["food.findById"] = () => query(null);
  assertApiError(await request("POST", "/track", {
    body: { foodId: FOOD_ID.toString(), quantity: 1 },
  }), 404);

  const history = await request("GET", `/track/${USER_ID}/${today}`);
  assert.equal(history.response.status, 200);
  db.handlers["track.find"] = (filter) => {
    assert.equal(String(filter.userId), USER_ID.toString());
    return query([]);
  };
  const ranged = await request("GET", `/track/${USER_ID}/2025-03-01?startAt=2025-03-01T00%3A00%3A00.000Z&endAt=2025-03-02T00%3A00%3A00.000Z`);
  assert.equal(ranged.response.status, 200);

  db.handlers["track.find"] = () => {
    throw new Error("database down");
  };
  assertApiError(await request("GET", `/track/${USER_ID}/${today}`), 500);
  assertApiError(await request("GET", `/track/${USER_ID}/2025-02-29`), 400);
  assertApiError(await request("GET", `/track/${USER_ID}/2025-03-01?startAt=bad`), 400);
  assertApiError(await request("GET", `/track/${CREATOR_ID}/2025-03-01`), 403);
  assertApiError(await request("GET", `/track/invalid/2025-03-01`), 400);
});

test("nutrition plan endpoints cover create, active lookup, check-ins, target updates, ownership, and invalid input", async (t) => {
  const db = createMockContext(t);
  assertApiError(await request("POST", "/plans", {
    body: { ...validPlanInput, age: 17 },
  }), 400);
  let createdPlan;
  db.handlers["plan.create"] = async (input) => {
    createdPlan = input;
    return { ...input, _id: PLAN_ID };
  };
  const created = await request("POST", "/plans", { body: validPlanInput });
  assert.equal(created.response.status, 201);
  assert.equal(createdPlan.userId, USER_ID);
  assert.equal(createdPlan.checkIns[0].weightKg, validPlanInput.currentWeightKg);

  db.handlers["plan.findOne"] = () => query(activePlan());
  const active = await request("GET", "/plans/active");
  assert.equal(active.response.status, 200);
  assert.equal(active.data.plan._id, PLAN_ID.toString());

  assertApiError(await request("POST", "/plans/not-an-id/checkins", {
    body: { weightKg: 80 },
  }), 400);
  assertApiError(await request("POST", `/plans/${PLAN_ID}/checkins`, {
    body: { weightKg: 20 },
  }), 400);
  assertApiError(await request("POST", `/plans/${PLAN_ID}/checkins`, {
    body: { weightKg: 80, date: "2099-01-01" },
  }), 400);

  const plan = activePlan();
  db.handlers["plan.findOne"] = () => query(plan);
  plan.startDate = "2020-01-01";
  const addedCheckin = await request("POST", `/plans/${PLAN_ID}/checkins`, {
    body: { weightKg: 80.5, date: "2020-01-02" },
  });
  assert.equal(addedCheckin.response.status, 200);
  assert.equal(plan.checkIns.length, 2);

  const checkin = await request("POST", `/plans/${PLAN_ID}/checkins`, {
    body: { weightKg: 79.5, date: today },
  });
  assert.equal(checkin.response.status, 200);
  assert.equal(plan.checkIns[0].weightKg, 79.5);

  db.handlers["plan.findOne"] = () => query(null);
  assertApiError(await request("POST", `/plans/${PLAN_ID}/checkins`, {
    body: { weightKg: 79, date: today },
  }), 404);
  db.handlers["plan.findOne"] = () => query(activePlan());
  assertApiError(await request("POST", `/plans/${PLAN_ID}/checkins`, {
    body: { weightKg: 79, date: "2020-01-01" },
  }), 400);

  assertApiError(await request("PUT", "/plans/not-an-id/targets", {
    body: {},
  }), 400);
  db.handlers["plan.findOne"] = () => query(null);
  assertApiError(await request("PUT", `/plans/${PLAN_ID}/targets`, {
    body: {},
  }), 404);
  db.handlers["plan.findOne"] = () => query(activePlan());
  const targets = await request("PUT", `/plans/${PLAN_ID}/targets`, {
    body: { calories: 1800, protein: 130, carbohydrates: 180, fat: 60 },
  });
  assert.equal(targets.response.status, 200);
  assert.equal(targets.data.plan.targets.calories, 1800);
  assertApiError(await request("PUT", `/plans/${PLAN_ID}/targets`, {
    body: { calories: 500, protein: 130, carbohydrates: 180, fat: 60 },
  }), 400);

  db.handlers["plan.findOne"] = () => {
    throw new Error("database down");
  };
  assertApiError(await request("GET", "/plans/active"), 500);
  db.handlers["plan.create"] = async () => {
    throw new Error("database down");
  };
  assertApiError(await request("POST", "/plans", {
    body: validPlanInput,
  }), 500);
});

test("community feed, publishing, following, upvotes, and comments cover validation and state changes", async (t) => {
  const db = createMockContext(t);
  const feed = await request("GET", "/blogs");
  assert.equal(feed.response.status, 200);
  assert.equal(feed.data[0].authorId, CREATOR_ID.toString());
  assert.equal(feed.data[0].hasUpvoted, false);

  let filter;
  db.handlers["blog.find"] = (value) => {
    filter = value;
    return query(db.data.blogs);
  };
  await request("GET", "/blogs?scope=following");
  assert.deepEqual(filter, { authorId: { $in: [] } });
  assertApiError(await request("POST", "/blogs", {
    body: { title: "x", content: "short" },
  }), 400);

  let uploaded = 0;
  serviceState.uploadBlogMedia = async () => {
    uploaded += 1;
    return {
      url: "https://cdn.example.test/post.jpg",
      publicId: "test/post",
      resourceType: "image",
      format: "jpg",
      width: 100,
      height: 100,
      duration: null,
    };
  };
  db.handlers["blog.create"] = async (input) => ({ ...input, _id: BLOG_ID, createdAt: new Date(), upvotes: [], comments: [] });
  const post = await request("POST", "/blogs", {
    form: {
      fields: { title: "A useful nutrition story", content: "A sufficiently long story about food and nutrition." },
      files: [{ field: "media", type: "image/jpeg", buffer: IMAGE_JPEG, name: "apple.jpg" }],
    },
  });
  assert.equal(post.response.status, 201);
  assert.equal(post.data.media[0].url, "https://cdn.example.test/post.jpg");
  assert.equal(uploaded, 1);
  assertApiError(await request("POST", "/blogs", {
    form: {
      fields: { title: "Another nutrition story", content: "A sufficiently long story about food and nutrition." },
      files: [{ field: "media", type: "text/plain", buffer: Buffer.from("bad") }],
    },
  }), 400);
  assertApiError(await request("POST", "/blogs", {
    form: {
      fields: { title: "Another nutrition story", content: "A sufficiently long story about food and nutrition." },
      files: [{ field: "media", type: "image/jpeg", buffer: Buffer.from("bad") }],
    },
  }), 400);
  assertApiError(await request("POST", "/blogs", {
    form: {
      fields: { title: "Another nutrition story", content: "A sufficiently long story about food and nutrition." },
      files: Array.from({ length: 5 }, () => ({
        field: "media",
        type: "image/jpeg",
        buffer: IMAGE_JPEG,
      })),
    },
  }), 400);
  const oversizedAttachment = Buffer.concat([IMAGE_JPEG, Buffer.alloc(25 * 1024 * 1024)]);
  assertApiError(await request("POST", "/blogs", {
    form: {
      fields: { title: "Another nutrition story", content: "A sufficiently long story about food and nutrition." },
      files: [{ field: "media", type: "image/jpeg", buffer: oversizedAttachment }],
    },
  }), 400);
  serviceState.cloudinaryConfigured = false;
  assertApiError(await request("POST", "/blogs", {
    form: {
      fields: { title: "Another nutrition story", content: "A sufficiently long story about food and nutrition." },
      files: [{ field: "media", type: "image/jpeg", buffer: IMAGE_JPEG }],
    },
  }), 503);
  serviceState.cloudinaryConfigured = true;

  assertApiError(await request("POST", `/users/${USER_ID}/follow`), 400);
  assertApiError(await request("POST", `/users/${USER_ID}/follow`), 400);
  const followed = await request("POST", `/users/${CREATOR_ID}/follow`);
  assert.equal(followed.response.status, 200);
  assert.equal(followed.data.isFollowing, true);
  const unfollowed = await request("DELETE", `/users/${CREATOR_ID}/follow`);
  assert.equal(unfollowed.response.status, 200);
  assert.equal(unfollowed.data.isFollowing, false);
  db.handlers["user.findById"] = () => query(null);
  assertApiError(await request("POST", `/users/${CREATOR_ID}/follow`), 404);
  db.handlers["user.findById"] = () => query({ _id: CREATOR_ID });

  assertApiError(await request("POST", "/blogs/not-an-id/upvote"), 400);
  db.handlers["blog.findById"] = () => query(null);
  assertApiError(await request("POST", `/blogs/${BLOG_ID}/upvote`), 404);
  db.handlers["blog.findById"] = () => query({ ...BLOG, upvotes: [] });
  db.handlers["blog.findByIdAndUpdate"] = () => query({ ...BLOG, upvotes: [USER_ID] });
  const toggledOn = await request("POST", `/blogs/${BLOG_ID}/upvote`);
  assert.equal(toggledOn.response.status, 200);
  assert.equal(toggledOn.data.hasUpvoted, true);

  db.handlers["blog.findById"] = () => query({ ...BLOG, upvotes: [USER_ID] });
  db.handlers["blog.findByIdAndUpdate"] = () => query({ ...BLOG, upvotes: [] });
  const toggledOff = await request("POST", `/blogs/${BLOG_ID}/upvote`);
  assert.equal(toggledOff.response.status, 200);
  assert.equal(toggledOff.data.hasUpvoted, false);

  assertApiError(await request("POST", `/blogs/${BLOG_ID}/comments`, {
    body: { content: "" },
  }), 400);
  assertApiError(await request("POST", `/blogs/${BLOG_ID}/comments`, {
    body: { content: "x".repeat(1001) },
  }), 400);
  db.handlers["blog.findById"] = () => query(null);
  assertApiError(await request("POST", `/blogs/${BLOG_ID}/comments`, {
    body: { content: "A valid comment." },
  }), 404);
  db.handlers["blog.findById"] = () => query({
    ...BLOG,
    comments: [],
    save: async function save() {},
  });
  const comment = await request("POST", `/blogs/${BLOG_ID}/comments`, {
    body: { content: "  Helpful comment  " },
  });
  assert.equal(comment.response.status, 201);
  assert.equal(comment.data.comments[0].content, "Helpful comment");
});

test("community database failures and upload cleanup are surfaced without silent success", async (t) => {
  const db = createMockContext(t);
  db.handlers["blog.find"] = () => {
    throw new Error("database down");
  };
  assertApiError(await request("GET", "/blogs"), 500);

  let deleted = 0;
  serviceState.deleteBlogMedia = async () => {
    deleted += 1;
  };
  db.handlers["blog.create"] = async () => {
    throw new Error("database down");
  };
  const failure = await request("POST", "/blogs", {
    form: {
      fields: { title: "A useful nutrition story", content: "A sufficiently long story about food and nutrition." },
      files: [{ field: "media", type: "image/jpeg", buffer: IMAGE_JPEG }],
    },
  });
  assertApiError(failure, 500);
  assert.equal(deleted, 1);
});

test("remaining database failure branches return explicit endpoint errors", async (t) => {
  const db = createMockContext(t);
  const failure = () => {
    throw new Error("database down");
  };

  db.handlers["user.findOne"] = failure;
  assertApiError(await request("POST", "/register", {
    auth: false,
    body: { name: "Rachna", email: EMAIL, password: "passphrase" },
  }), 500);
  assertApiError(await request("POST", "/auth/google", {
    auth: false,
    body: { credential: "signed-token" },
  }), 500);

  db.handlers["user.findOne"] = () => query(USER);
  db.handlers["emailOtp.findOne"] = failure;
  assertApiError(await request("POST", "/auth/email-otp/request", {
    auth: false,
    body: { email: EMAIL },
  }), 500);
  assertApiError(await request("POST", "/auth/email-otp/verify", {
    auth: false,
    body: { email: EMAIL, code: "123456" },
  }), 500);
  assertApiError(await request("POST", "/auth/email-otp/register/verify", {
    auth: false,
    body: { name: "Rachna", email: EMAIL, code: "123456" },
  }), 500);

  const checkinPlan = activePlan({
    save: async function save() {
      throw new Error("database down");
    },
  });
  db.handlers["plan.findOne"] = () => query(checkinPlan);
  assertApiError(await request("POST", `/plans/${PLAN_ID}/checkins`, {
    body: { weightKg: 79, date: today },
  }), 500);
  const targetPlan = activePlan({
    save: async function save() {
      throw new Error("database down");
    },
  });
  db.handlers["plan.findOne"] = () => query(targetPlan);
  assertApiError(await request("PUT", `/plans/${PLAN_ID}/targets`, {
    body: { calories: 1800, protein: 130, carbohydrates: 180, fat: 60 },
  }), 500);
  assertApiError(await request("POST", `/plans/${PLAN_ID}/checkins`, {
    body: { weightKg: 80, date: "not-a-date" },
  }), 400);

  db.handlers["user.updateOne"] = failure;
  assertApiError(await request("POST", `/users/${CREATOR_ID}/follow`), 500);
  assertApiError(await request("DELETE", `/users/${CREATOR_ID}/follow`), 500);
  assertApiError(await request("DELETE", "/users/not-an-id/follow"), 400);
  db.handlers["blog.findById"] = () => query(BLOG);
  db.handlers["blog.findByIdAndUpdate"] = failure;
  assertApiError(await request("POST", `/blogs/${BLOG_ID}/upvote`), 500);
  db.handlers["blog.findById"] = () => query({
    ...BLOG,
    comments: [],
    save: async function save() {
      throw new Error("database down");
    },
  });
  assertApiError(await request("POST", `/blogs/${BLOG_ID}/comments`, {
    body: { content: "A valid comment for this post." },
  }), 500);

  db.handlers["user.findOne"] = () => query({
    ...USER,
    save: async function save() {
      throw new Error("database down");
    },
  });
  assertApiError(await request("PUT", "/profile/avatar", {
    body: { avatarId: "apple" },
  }), 500);
  db.handlers["user.findOneAndUpdate"] = failure;
  assertApiError(await request("PUT", "/water/goal", {
    body: { goalMl: 2200 },
  }), 500);
});

test("avatar selection and upload validate input, persist profile data, and clean replaced images", async (t) => {
  const db = createMockContext(t);
  assertApiError(await request("PUT", "/profile/avatar", {
    body: { avatarId: "unknown" },
  }), 400);
  const user = { ...USER, profileImagePublicId: "old/avatar", save: async function save() {} };
  db.handlers["user.findOne"] = () => query(user);
  const avatar = await request("PUT", "/profile/avatar", {
    body: { avatarId: "apple" },
  });
  assert.equal(avatar.response.status, 200);
  assert.equal(avatar.data.avatarId, "apple");
  assert.equal(user.profileImagePublicId, null);
  db.handlers["user.findOne"] = () => query(null);
  assertApiError(await request("PUT", "/profile/avatar", {
    body: { avatarId: "leaf" },
  }), 404);
  db.handlers["user.findOne"] = () => query(user);

  user.profileImagePublicId = "old/avatar";
  let deleted = 0;
  serviceState.deleteProfileImage = async () => {
    deleted += 1;
  };
  serviceState.uploadProfileImage = async () => ({
    url: "https://cdn.example.test/avatar.jpg",
    publicId: "new/avatar",
  });
  const uploaded = await request("POST", "/profile/avatar/upload", {
    form: { files: [{ field: "avatar", type: "image/jpeg", buffer: IMAGE_JPEG }] },
  });
  assert.equal(uploaded.response.status, 200);
  assert.equal(uploaded.data.profileImageUrl, "https://cdn.example.test/avatar.jpg");
  assert.equal(deleted, 1);

  assertApiError(await request("POST", "/profile/avatar/upload", {
    form: {},
  }), 400);
  assertApiError(await request("POST", "/profile/avatar/upload", {
    form: { files: [{ field: "avatar", type: "text/plain", buffer: Buffer.from("bad") }] },
  }), 400);
  const invalid = await request("POST", "/profile/avatar/upload", {
    form: { files: [{ field: "avatar", type: "image/jpeg", buffer: Buffer.from("invalid") }] },
  });
  assertApiError(invalid, 400);
  const oversizedAvatar = Buffer.concat([IMAGE_JPEG, Buffer.alloc(5 * 1024 * 1024)]);
  assertApiError(await request("POST", "/profile/avatar/upload", {
    form: { files: [{ field: "avatar", type: "image/jpeg", buffer: oversizedAvatar }] },
  }), 400);
  user.save = async function save() {
    throw new Error("database down");
  };
  serviceState.uploadProfileImage = async () => ({
    url: "https://cdn.example.test/unused.jpg",
    publicId: "unused/avatar",
  });
  const failedSave = await request("POST", "/profile/avatar/upload", {
    form: { files: [{ field: "avatar", type: "image/jpeg", buffer: IMAGE_JPEG }] },
  });
  assertApiError(failedSave, 502);
  assert.equal(deleted, 2);

  user.save = async function save() {};
  serviceState.cloudinaryConfigured = false;
  assertApiError(await request("POST", "/profile/avatar/upload", {
    form: { files: [{ field: "avatar", type: "image/jpeg", buffer: IMAGE_JPEG }] },
  }), 503);
});

test("water goals and logs handle defaults, valid writes, invalid values, unknown users, and database failures", async (t) => {
  const db = createMockContext(t);
  const defaultGoal = await request("GET", "/water/goal");
  assert.equal(defaultGoal.response.status, 200);
  assert.equal(defaultGoal.data.waterGoalMl, 2000);

  assertApiError(await request("PUT", "/water/goal", { body: { goalMl: 0 } }), 400);
  assertApiError(await request("PUT", "/water/goal", { body: { goalMl: 1.5 } }), 400);
  db.handlers["user.findOneAndUpdate"] = () => query({ waterGoalMl: 2500 });
  const savedGoal = await request("PUT", "/water/goal", { body: { goalMl: 2500 } });
  assert.equal(savedGoal.response.status, 200);
  assert.equal(savedGoal.data.waterGoalMl, 2500);

  db.handlers["user.findOneAndUpdate"] = () => query(null);
  assertApiError(await request("PUT", "/water/goal", { body: { goalMl: 2500 } }), 404);
  assertApiError(await request("GET", "/water/2025-02-29"), 400);
  const entries = await request("GET", `/water/${today}`);
  assert.equal(entries.response.status, 200);
  assert.deepEqual(entries.data, []);

  assertApiError(await request("POST", "/water", {
    body: { amountMl: 0, date: today },
  }), 400);
  assertApiError(await request("POST", "/water", {
    body: { amountMl: 250, date: "bad" },
  }), 400);
  const entry = await request("POST", "/water", {
    body: { amountMl: 250, date: today },
  });
  assert.equal(entry.response.status, 201);
  assert.equal(entry.data.amountMl, 250);
  assert.equal(entry.data.userId, USER_ID.toString());

  db.handlers["user.findOne"] = () => query(null);
  assertApiError(await request("POST", "/water", {
    body: { amountMl: 250, date: today },
  }), 404);
  db.handlers["user.findOne"] = () => query(USER);

  db.handlers["water.create"] = async () => {
    throw new Error("database down");
  };
  assertApiError(await request("POST", "/water", {
    body: { amountMl: 250, date: today },
  }), 500);

  db.handlers["user.findOne"] = () => query(null);
  assertApiError(await request("GET", "/water/goal"), 404);
  assertApiError(await request("GET", `/water/${today}`), 404);

  db.handlers["user.findOne"] = () => query(USER);
  db.handlers["water.find"] = () => {
    throw new Error("database down");
  };
  assertApiError(await request("GET", `/water/${today}`), 500);
  db.handlers["user.findOne"] = () => {
    throw new Error("database down");
  };
  assertApiError(await request("GET", "/water/goal"), 500);
});

test("API root, CORS preflight, malformed bodies, and unknown routes return explicit responses", async () => {
  const root = await request("GET", "/", { auth: false });
  assert.equal(root.response.status, 200);
  assert.match(root.data.message, /API is running/);

  const preflight = await request("OPTIONS", "/foods", {
    auth: false,
    headers: {
      Origin: "https://app.example.test",
      "Access-Control-Request-Method": "GET",
      "Access-Control-Request-Headers": "authorization",
    },
  });
  assert.equal(preflight.response.status, 204);
  assert.ok(preflight.response.headers.has("access-control-allow-origin"));

  assertApiError(await request("POST", "/login", {
    auth: false,
    raw: "{\"email\":",
  }), 400);
  assertApiError(await request("POST", "/login", {
    auth: false,
    raw: JSON.stringify({ value: "x".repeat(110_000) }),
  }), 413);

  const unknown = await request("GET", "/not-a-route", { auth: false });
  assert.equal(unknown.response.status, 404);
  assert.equal(unknown.data.message, "Endpoint not found.");
});
