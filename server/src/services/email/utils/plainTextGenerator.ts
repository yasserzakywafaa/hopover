/**
 * Generate a plain text version from email data
 * This is a simple utility to create plain text fallbacks for emails
 */

export interface ProjectReadyPlainTextData {
  userName: string;
  projectTitle: string;
  projectUrl: string;
}

export interface ContactUserPlainTextData {
  name: string;
  message?: string;
}

export interface ContactAdminPlainTextData {
  name: string;
  email: string;
  subject: string;
  message: string;
}


/**
 * Generate plain text for project ready email
 */
export const generateProjectReadyPlainText = (
  data: ProjectReadyPlainTextData,
): string => {
  const { userName, projectTitle, projectUrl } = data;
  return `
Your project is ready! 🎉

Hello ${userName},

Great news! Your project "${projectTitle}" has been successfully generated and is now ready to view.

Read your project here: ${projectUrl} 

Best regards,
The Hopover team (by Swissli)
  `.trim();
};

/**
 * Generate plain text for contact user confirmation email
 */
export const generateContactUserPlainText = (
  data: ContactUserPlainTextData,
): string => {
  const { name, message } = data;
  let text = `
Thank you for contacting us!

Hello ${name},

Thank you for reaching out to us. We have received your message and our team will get back to you as soon as possible.
  `.trim();

  if (message) {
    text += `\n\nYour Message:\n${message}`;
  }

  text += `\n\nBest regards,\nThe Hopover team (by Swissli)`;

  return text;
};

/**
 * Generate plain text for contact admin notification email
 */
export const generateContactAdminPlainText = (
  data: ContactAdminPlainTextData,
): string => {
  const { name, email, subject, message } = data;
  return `
New Contact Form Submission

Sender Details:
Name: ${name}
Email: ${email}
Subject: ${subject}

Message:
${message}

Reply to: ${email}

Best regards,
The Hopover team (by Swissli)
  `.trim();
};

