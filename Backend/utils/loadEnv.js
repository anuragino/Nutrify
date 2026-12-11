const fs = require("node:fs");
const path = require("node:path");
const dotenv = require("dotenv");

const backendDirectory = path.resolve(__dirname, "..");

// Load config.env first; .env fills missing values, while deployment variables remain untouched.
for (const fileName of ["config.env", ".env"]) {
    const filePath = path.join(backendDirectory, fileName);
    if (fs.existsSync(filePath)) {
        const result = dotenv.config({path:filePath});
        if (result.error) throw result.error;
    }
}
