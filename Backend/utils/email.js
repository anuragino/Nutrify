const nodemailer = require("nodemailer");

let transporter;

function getEmailTransporter() {
    const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASSWORD } = process.env;
    const port = Number(SMTP_PORT);

    if (!SMTP_HOST || !Number.isInteger(port) || port < 1 || port > 65535
        || !SMTP_USER || !SMTP_PASSWORD) {
        throw new Error("Email delivery is not configured");
    }

    if (!transporter) {
        transporter = nodemailer.createTransport({
            host: SMTP_HOST,
            port,
            secure: port === 465,
            auth: { user: SMTP_USER, pass: SMTP_PASSWORD }
        });
    }

    return transporter;
}

// Send purpose-specific copy for login codes and new-account verification codes.
async function sendEmailOtp(email, code, purpose = "login") {
    const mailer = getEmailTransporter();
    const from = process.env.SMTP_FROM || process.env.SMTP_USER;
    const isRegistration = purpose === "register";
    const subject = isRegistration ? "Verify your Nutrify account" : "Your Nutrify sign-in code";
    const action = isRegistration ? "verify your email and create your Nutrify account" : "sign in to Nutrify";

    await mailer.sendMail({
        from,
        to: email,
        subject,
        text: `Your Nutrify verification code is ${code}. Use it to ${action}. It expires in 10 minutes. If you did not request this code, you can ignore this email.`,
        html: `<p>Your Nutrify verification code is <strong>${code}</strong>.</p><p>Use it to ${action}. It expires in 10 minutes. If you did not request this code, you can ignore this email.</p>`
    });
}

module.exports = { sendEmailOtp };
