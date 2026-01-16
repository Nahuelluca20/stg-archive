export function buildEmailHtml(title: string, content: string): string {
	return `<!DOCTYPE html>
<html>
<body style="font-family: sans-serif; padding: 20px;">
	<h2>${title}</h2>
	${content}
</body>
</html>`;
}

export function buildButton(href: string, text: string): string {
	return `<a href="${href}" style="display: inline-block; background: #4F46E5; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px;">${text}</a>`;
}
