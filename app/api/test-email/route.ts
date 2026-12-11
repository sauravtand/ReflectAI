import { NextResponse } from "next/server";
import { Resend } from "resend";

export async function POST(request: Request) {
  // Temporary test endpoint.
  // Only allow requests from your local development machine.
  if (process.env.NODE_ENV !== "development") {
    return NextResponse.json({ error: "Test endpoint is disabled." }, { status: 403 });
  }

  const origin = request.headers.get("origin");

  if (origin !== "http://localhost:3000") {
    return NextResponse.json({ error: "Request origin not allowed." }, { status: 403 });
  }

  const apiKey = process.env.RESEND_API_KEY;

  if (!apiKey) {
    return NextResponse.json({ error: "Resend API key is missing." }, { status: 500 });
  }

  const resend = new Resend(apiKey);

  const { data, error } = await resend.emails.send({
    from: "ReflectAI <onboarding@resend.dev>",
    to: ["sauravtand2375@gmail.com"],
    subject: "ReflectAI - Test Email",
    html: `
      <div style="font-family:Arial,sans-serif;padding:24px;">
        <h1 style="color:#166534;">Hello Saurav!</h1>

        <p>Your ReflectAI email system is working.</p>

        <p>
          Soon, ReflectAI will remind you to finish
          your journal at <strong>7:00 PM</strong>.
        </p>

        <p>Happy journaling!</p>

        <p><strong>ReflectAI</strong></p>
      </div>
    `,
  });

  if (error) {
    console.error("Resend test failed:", error.message);

    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({
    success: true,
    emailId: data?.id,
  });
}
