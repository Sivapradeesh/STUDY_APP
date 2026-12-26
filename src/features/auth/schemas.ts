import { z } from "zod";

export const emailSchema = z.string().trim().min(1, "Enter your email").pipe(z.email("Enter a valid email address"));

export const newPasswordSchema = z
  .string()
  .min(8, "Use at least 8 characters")
  .max(72, "Use 72 characters or fewer")
  .refine((value) => /[A-Za-z]/.test(value) && /\d/.test(value), "Include at least one letter and one number");

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, "Enter your password"),
});

export const signupSchema = z
  .object({
    full_name: z.string().trim().min(1, "Enter your name").max(120, "Use 120 characters or fewer"),
    email: emailSchema,
    password: newPasswordSchema,
    confirm: z.string(),
  })
  .refine((values) => values.password === values.confirm, { path: ["confirm"], message: "Passwords don't match" });

export const forgotSchema = z.object({ email: emailSchema });

export const updatePasswordSchema = z
  .object({ password: newPasswordSchema, confirm: z.string() })
  .refine((values) => values.password === values.confirm, { path: ["confirm"], message: "Passwords don't match" });

export type LoginValues = z.infer<typeof loginSchema>;
export type SignupValues = z.infer<typeof signupSchema>;
export type ForgotValues = z.infer<typeof forgotSchema>;
export type UpdatePasswordValues = z.infer<typeof updatePasswordSchema>;
