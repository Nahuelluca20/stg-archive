import { describe, expect, it } from "vitest";
import { buildButton, buildEmailHtml } from "./emailTemplates";

describe("emailTemplates", () => {
	it("buildEmailHtml wraps title and content", () => {
		const html = buildEmailHtml("Hello", "<p>Content</p>");
		expect(html).toContain("<!DOCTYPE html>");
		expect(html).toContain("<h2>Hello</h2>");
		expect(html).toContain("<p>Content</p>");
	});

	it("buildButton renders href and text", () => {
		const html = buildButton("https://example.com", "Click me");
		expect(html).toContain('href="https://example.com"');
		expect(html).toContain(">Click me</a>");
		expect(html).toContain("background: #4F46E5");
	});
});
