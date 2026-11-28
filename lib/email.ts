import { Resend } from 'resend'

/**
 * 📧 Email sending via Resend
 */

const resend = process.env.RESEND_API_KEY ? new Resend(process.env.RESEND_API_KEY) : null

export async function sendEmail({
  to,
  subject,
  html,
  headers,
}: {
  to: string
  subject: string
  html: string
  headers?: Record<string, string>
}) {
  if (!resend) {
    throw new Error(
      'RESEND_API_KEY is not configured on the server. Add it in Vercel env vars.'
    )
  }

  try {
    const fromEmail = process.env.FROM_EMAIL || 'hello@foroneday.app'

    console.log('Sending email via Resend:', {
      to,
      from: fromEmail,
      subject,
      hasApiKey: !!process.env.RESEND_API_KEY,
    })

    const { data, error } = await resend.emails.send({
      from: `For One Day <${fromEmail}>`,
      to,
      subject,
      html,
      replyTo: fromEmail,
      headers: headers || {},
    })

    if (error) {
      console.error('Resend API error:', error)
      throw new Error(error.message || 'Resend rejected the email')
    }

    if (!data?.id) {
      throw new Error('Resend did not return a message id')
    }

    console.log('Resend sent:', data.id)
    return data
  } catch (error) {
    console.error('Failed to send email:', error)
    // Log more details about the error
    if (error instanceof Error) {
      console.error('Error message:', error.message)
      console.error('Error stack:', error.stack)
    }
    throw error
  }
}

/**
 * Household member invitation (Step 5)
 */
export async function sendHouseholdInviteEmail({
  to,
  inviterName,
  householdName,
  role,
  inviteUrl,
}: {
  to: string
  inviterName: string
  householdName: string
  role: string
  inviteUrl: string
}) {
  const roleLabel =
    role === 'spouse'
      ? 'partner'
      : role === 'child'
        ? 'family member'
        : 'household member'

  const subject = `${inviterName} invited you to ${householdName} on For One Day`
  const html = `
    <div style="font-family: system-ui, -apple-system, sans-serif; max-width: 600px; margin: 0 auto; padding: 24px;">
      <h1 style="color: #1f2937; font-size: 24px; margin-bottom: 12px;">
        Join ${householdName}
      </h1>
      <p style="color: #4b5563; font-size: 16px; line-height: 1.6;">
        <strong>${inviterName}</strong> invited you to join their household on For One Day as a ${roleLabel}.
        You'll share the same home for daily planning — and Pro benefits if their household has Pro.
      </p>
      <a href="${inviteUrl}"
         style="display: inline-block; background: #1e3a5f; color: white; padding: 14px 28px;
                text-decoration: none; border-radius: 999px; font-weight: 600; margin: 24px 0;">
        Accept invitation
      </a>
      <p style="color: #6b7280; font-size: 13px; line-height: 1.5;">
        This link expires in 14 days. If you already have an account, sign in with <strong>${to}</strong> when prompted.
      </p>
      <hr style="border: none; border-top: 1px solid #e5e7eb; margin: 28px 0;">
      <p style="color: #9ca3af; font-size: 12px;">
        For One Day — your household's daily plan on the kitchen wall.
      </p>
    </div>
  `

  return sendEmail({ to, subject, html })
}

/**
 * Welcome email for new users
 */
export async function sendWelcomeEmail({
  to,
  name,
}: {
  to: string
  name: string
}) {
  const subject = 'Welcome to For One Day!'
  const appUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://foroneday.app'
  
  const html = `
    <div style="font-family: system-ui, -apple-system, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
      <h1 style="color: #1f2937; font-size: 28px; margin-bottom: 16px;">
        Welcome to For One Day, ${name}!
      </h1>
      
      <p style="color: #4b5563; font-size: 16px; line-height: 1.6; margin-bottom: 20px;">
        Thank you for joining us. Your home's daily plan is ready — schedule, dinner, and lists
        in one calm place on the kitchen wall.
      </p>
      
      <div style="background: #f9fafb; border-radius: 8px; padding: 24px; margin: 24px 0;">
        <h2 style="color: #1f2937; font-size: 20px; margin-bottom: 12px;">
          Getting Started
        </h2>
        <ul style="color: #4b5563; font-size: 16px; line-height: 1.8; margin: 0; padding-left: 20px;">
          <li>Plan tonight's dinner on Today</li>
          <li>Add a few things to the shopping list</li>
          <li>Upload family photos for the kitchen tablet in Settings</li>
        </ul>
      </div>
      
      <a href="${appUrl}/dashboard" 
         style="display: inline-block; background: #2563eb; color: white; padding: 12px 24px; 
                text-decoration: none; border-radius: 6px; font-weight: 600; margin: 24px 0;">
        Go to Dashboard
      </a>
      
      <hr style="border: none; border-top: 1px solid #e5e7eb; margin: 32px 0;">
      
      <p style="color: #6b7280; font-size: 12px; text-align: center; margin-bottom: 8px;">
        This is a transactional email from For One Day.
      </p>
      
      <p style="color: #6b7280; font-size: 12px; text-align: center; margin-bottom: 16px;">
        Questions? Reply to this email - we're here to help.
      </p>
      
      <p style="color: #6b7280; font-size: 12px; text-align: center;">
        <a href="${appUrl}/unsubscribe?email=${encodeURIComponent(to)}" 
           style="color: #6b7280; text-decoration: underline;">
          Unsubscribe from emails
        </a>
      </p>
      
      <p style="color: #6b7280; font-size: 14px; margin-top: 24px;">
        With gratitude,<br>
        The For One Day Team
      </p>
    </div>
  `
  
  return sendEmail({ to, subject, html })
}
