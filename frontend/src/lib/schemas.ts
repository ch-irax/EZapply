import { z } from "zod"

const optionalUrl = z
  .string()
  .trim()
  .refine((value) => value === "" || /^https:\/\/\S+$/i.test(value), "Use a full https URL or leave this blank.")

export const loginSchema = z.object({
  email: z.string().trim().email("Enter a valid email."),
  password: z.string().min(1, "Enter your password."),
})

export const signupSchema = z
  .object({
    name: z.string().trim().min(2, "Enter your name."),
    email: z.string().trim().email("Enter a valid email."),
    password: z
      .string()
      .min(8, "Use at least 8 characters.")
      .regex(/[A-Za-z]/, "Include a letter.")
      .regex(/\d/, "Include a number."),
    confirm: z.string(),
  })
  .refine((value) => value.password === value.confirm, {
    path: ["confirm"],
    message: "Passwords do not match.",
  })

export const forgotSchema = z.object({
  email: z.string().trim().email("Enter a valid email."),
})

export const resetSchema = z
  .object({
    email: z.string().trim().email("Enter the account email."),
    token: z.string().trim().min(8, "This reset link is missing a token."),
    password: z
      .string()
      .min(8, "Use at least 8 characters.")
      .regex(/[A-Za-z]/, "Include a letter.")
      .regex(/\d/, "Include a number."),
    confirm: z.string(),
  })
  .refine((value) => value.password === value.confirm, {
    path: ["confirm"],
    message: "Passwords do not match.",
  })

const textItem = {
  id: z.string().min(1),
}

export const profileSchema = z.object({
  firstName: z.string().trim().min(1, "Enter a first name."),
  lastName: z.string().trim().min(1, "Enter a last name."),
  headline: z.string().trim().min(2, "Add a short headline.").max(120),
  email: z.string().trim().email("Enter a valid email."),
  phone: z
    .string()
    .trim()
    .refine((value) => value === "" || /^[0-9+().\-\s]{7,20}$/.test(value), "Enter a phone number or leave it blank."),
  location: z.string().trim().min(2, "Enter a location."),
  summary: z.string().trim().min(20, "Write at least a short summary.").max(800),
  yearsOfExperience: z.number().min(0, "Years cannot be negative.").max(50),
  skills: z.array(z.string().trim().min(1)).min(1, "Add at least one skill."),
  education: z
    .array(
      z.object({
        ...textItem,
        school: z.string().trim().min(2, "Enter a school."),
        credential: z.string().trim().min(2, "Enter a credential."),
        year: z.string().trim().min(4, "Enter a year."),
      }),
    )
    .min(1, "Add at least one education entry."),
  experience: z
    .array(
      z.object({
        ...textItem,
        company: z.string().trim().min(2),
        title: z.string().trim().min(2),
        start: z.string().trim().min(4),
        end: z.string().trim().min(2),
        summary: z.string().trim().min(8),
      }),
    )
    .min(1, "Add at least one role."),
  projects: z.array(
    z.object({
      ...textItem,
      name: z.string().trim().min(2),
      summary: z.string().trim().min(8),
      url: optionalUrl,
    }),
  ),
  certifications: z.array(
    z.object({
      ...textItem,
      name: z.string().trim().min(2),
      issuer: z.string().trim().min(2),
      year: z.string().trim().min(4),
    }),
  ),
  links: z.object({
    linkedin: optionalUrl,
    github: optionalUrl,
    portfolio: optionalUrl,
  }),
  preferences: z.object({
    roles: z.array(z.string().trim().min(1)).min(1, "Add a target role."),
    locations: z.array(z.string().trim().min(1)).min(1, "Add a preferred location."),
    employmentTypes: z.array(z.enum(["full-time", "part-time", "contract", "internship"])).min(1, "Choose an employment type."),
    salaryNote: z.string().trim().max(40),
  }),
})

export const followUpSchema = z.object({
  company: z.string().trim().min(2, "Enter a company."),
  contactName: z.string().trim().min(2, "Enter a contact name."),
  dueOn: z.string().min(8, "Choose a date."),
  note: z.string().trim().max(280),
})

export const deleteAccountSchema = z.object({
  confirm: z.string().refine((value) => value === "DELETE", "Type DELETE to confirm."),
})

export type LoginValues = z.infer<typeof loginSchema>
export type SignupValues = z.infer<typeof signupSchema>
export type ForgotValues = z.infer<typeof forgotSchema>
export type ResetValues = z.infer<typeof resetSchema>
export type ProfileValues = z.infer<typeof profileSchema>
export type FollowUpValues = z.infer<typeof followUpSchema>
