const test = require("node:test");
const assert = require("node:assert/strict");
const {
  identifyFoodsFromImage,
  normalizeRecognizedFoods,
  validateFoodImage,
} = require("../utils/geminiFoodVision");

test("requires a supported image with a matching file signature", () => {
  const validJpeg = {
    buffer: Buffer.from([0xff, 0xd8, 0xff, 0x00]),
    mimetype: "image/jpeg",
    size: 4,
  };
  assert.deepEqual(validateFoodImage(validJpeg), { value: true });
  assert.match(validateFoodImage({ ...validJpeg, mimetype: "image/svg+xml" }).error, /JPEG/);
  assert.match(validateFoodImage({ ...validJpeg, buffer: Buffer.from("invalid") }).error, /valid/);
  assert.match(validateFoodImage({ ...validJpeg, size: 9 * 1024 * 1024 }).error, /8 MB/);
});

test("normalizes only bounded food names, confidence values, and portion estimates", () => {
  assert.deepEqual(normalizeRecognizedFoods({
    foods: [
      { name: "  Apple ", confidence: 0.912, estimatedGrams: 175 },
      { name: "Uncertain", confidence: 2, estimatedGrams: 100 },
      { name: "Unknown weight", confidence: 0.5, estimatedGrams: 0 },
    ],
  }), [
    { name: "Apple", confidence: 91, estimatedGrams: 175 },
  ]);
  assert.throws(() => normalizeRecognizedFoods({ foods: "invalid" }), /invalid/);
});

test("sends images to Gemini using the backend key and returns normalized identification", async () => {
  const originalFetch = global.fetch;
  const oldKey = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = "test-gemini-key";
  let requestUrl;
  let requestOptions;
  global.fetch = async (url, options) => {
    requestUrl = new URL(url);
    requestOptions = options;
    return {
      ok: true,
      json: async () => ({
        candidates: [{
          content: {
            parts: [{
              text: JSON.stringify({
                foods: [{ name: "Apple", confidence: 0.9, estimatedGrams: 170 }],
              }),
            }],
          },
        }],
      }),
    };
  };

  try {
    const foods = await identifyFoodsFromImage(Buffer.from("food photo"), "image/png");
    const requestBody = JSON.parse(requestOptions.body);
    assert.equal(requestUrl.hostname, "generativelanguage.googleapis.com");
    assert.equal(requestUrl.search, "");
    assert.equal(requestOptions.headers["x-goog-api-key"], "test-gemini-key");
    assert.equal(requestBody.contents[0].parts[1].inline_data.mime_type, "image/png");
    assert.equal(requestBody.contents[0].parts[1].inline_data.data, Buffer.from("food photo").toString("base64"));
    assert.deepEqual(foods, [{ name: "Apple", confidence: 90, estimatedGrams: 170 }]);
  } finally {
    global.fetch = originalFetch;
    if (oldKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = oldKey;
  }
});

test("fails explicitly when the Gemini backend key is not configured", async () => {
  const oldKey = process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_API_KEY;
  try {
    await assert.rejects(
      identifyFoodsFromImage(Buffer.from("photo"), "image/jpeg"),
      { code: "GEMINI_API_KEY_MISSING" }
    );
  } finally {
    if (oldKey !== undefined) process.env.GEMINI_API_KEY = oldKey;
  }
});
