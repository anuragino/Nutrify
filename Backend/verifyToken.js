require("./utils/loadEnv");
const { verifyAuthToken } = require("./utils/jwt");

// Validate bearer credentials and attach trusted token claims for protected routes.
function verifyToken(req,res,next){
    const secretKey = process.env.secretKey;
    if (typeof secretKey !== "string" || secretKey.length === 0) {
        return res.status(500).send({message:"Authentication is not configured"});
    }

    const bearerMatch = /^Bearer\s+(\S+)$/i.exec(req.headers.authorization || "");
    if (!bearerMatch) {
        return res.status(401).send({message:"Please send a valid bearer token"});
    }

    try {
        req.auth = verifyAuthToken(bearerMatch[1],secretKey);
        next();
    } catch (err) {
        res.status(403).send({message:"Invalid Token"});
    }
}

module.exports = verifyToken;