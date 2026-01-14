export interface EmailConfig {
	apiKey: string;
	fromEmail: string;
}

interface EmailOptions {
	to: string;
	subject: string;
	html: string;
}

const RESEND_API_URL = "https://api.resend.com/emails";
const DEFAULT_FROM_EMAIL = "noreply@yourdomain.com";

export function getEmailConfig(env: CloudflareBindings): EmailConfig | null {
	if (!env.RESEND_API_KEY) return null;
	return {
		apiKey: env.RESEND_API_KEY,
		fromEmail: env.FROM_EMAIL || DEFAULT_FROM_EMAIL,
	};
}

async function sendEmail(
	config: EmailConfig,
	options: EmailOptions,
): Promise<void> {
	const response = await fetch(RESEND_API_URL, {
		method: "POST",
		headers: {
			Authorization: `Bearer ${config.apiKey}`,
			"Content-Type": "application/json",
		},
		body: JSON.stringify({
			from: config.fromEmail,
			...options,
		}),
	});

	if (!response.ok) {
		const errorText = await response.text();
		throw new Error(`Failed to send email: ${errorText}`);
	}
}

function buildEmailHtml(title: string, content: string): string {
	return `<!DOCTYPE html>
<html>
<body style="font-family: sans-serif; padding: 20px;">
	<h2>${title}</h2>
	${content}
</body>
</html>`;
}

function buildButton(href: string, text: string): string {
	return `<a href="${href}" style="display: inline-block; background: #4F46E5; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px;">${text}</a>`;
}

export async function sendInvitation(
	config: EmailConfig,
	email: string,
	orgName: string,
	inviteUrl: string,
): Promise<void> {
	const content = `
	<p>Click the button below to set up your account and join the team.</p>
	${buildButton(inviteUrl, "Accept Invitation")}
	<p style="color: #666; margin-top: 20px;">This invitation expires in 7 days.</p>`;

	await sendEmail(config, {
		to: email,
		subject: `You've been invited to join ${orgName}`,
		html: buildEmailHtml(`You've been invited to join ${orgName}`, content),
	});
}

export async function sendPasswordReset(
	config: EmailConfig,
	email: string,
	resetUrl: string,
): Promise<void> {
	const content = `
	<p>Click the button below to reset your password.</p>
	${buildButton(resetUrl, "Reset Password")}
	<p style="color: #666; margin-top: 20px;">This link expires in 1 hour.</p>`;

	await sendEmail(config, {
		to: email,
		subject: "Reset your password",
		html: buildEmailHtml("Reset Your Password", content),
	});
}

export async function sendWelcome(
	config: EmailConfig,
	email: string,
	name: string,
): Promise<void> {
	const content = "<p>Your account has been set up successfully.</p>";

	await sendEmail(config, {
		to: email,
		subject: "Welcome!",
		html: buildEmailHtml(`Welcome, ${name}!`, content),
	});
}
