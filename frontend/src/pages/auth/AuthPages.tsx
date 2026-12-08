import { zodResolver } from "@hookform/resolvers/zod"
import { useEffect, useState } from "react"
import { useForm } from "react-hook-form"
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Field } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { SAMPLE_ACCOUNT } from "@/constants/sample"
import { useDocumentTitle } from "@/hooks/useDocumentTitle"
import { forgotSchema, loginSchema, resetSchema, signupSchema, type ForgotValues, type LoginValues, type ResetValues, type SignupValues } from "@/lib/schemas"
import { errorText } from "@/lib/utils"
import { paths } from "@/routes/paths"
import { authService } from "@/services"
import { useAuth } from "@/state/auth"

export function LoginPage() {
  useDocumentTitle("Sign in")
  const navigate = useNavigate()
  const location = useLocation()
  const { signIn } = useAuth()
  const from = (location.state as { from?: string } | null)?.from || paths.app
  const form = useForm<LoginValues>({ resolver: zodResolver(loginSchema), defaultValues: { email: "", password: "" } })

  return (
    <form
      noValidate
      className="space-y-4"
      onSubmit={form.handleSubmit(async (values) => {
        try {
          const session = await authService.login(values.email, values.password)
          signIn(session)
          toast.success("Signed in to the sample workspace")
          navigate(from)
        } catch (error) {
          form.setError("root", { message: errorText(error) })
        }
      })}
    >
      <div>
        <h1 className="font-display text-4xl">Sign in</h1>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">Checks preview accounts stored in this tab. The password is not sent to a server.</p>
      </div>
      <Field label="Email" htmlFor="email" error={form.formState.errors.email?.message}>
        <Input id="email" type="email" autoComplete="username" {...form.register("email")} />
      </Field>
      <Field label="Password" htmlFor="password" error={form.formState.errors.password?.message}>
        <Input id="password" type="password" autoComplete="current-password" {...form.register("password")} />
      </Field>
      {form.formState.errors.root ? (
        <p role="alert" className="text-sm text-destructive">
          {form.formState.errors.root.message}
        </p>
      ) : null}
      <Button type="submit" className="w-full" disabled={form.formState.isSubmitting}>
        {form.formState.isSubmitting ? "Signing in" : "Sign in"}
      </Button>
      <p className="rounded-lg bg-muted px-3 py-2 text-sm leading-6">
        Sample account: {SAMPLE_ACCOUNT.email} / {SAMPLE_ACCOUNT.password}. It changes only if you reset it in this tab.
      </p>
      <p className="text-sm">
        <Link to={paths.forgot} className="underline">
          Forgot password
        </Link>
        {" · "}
        <Link to={paths.signup} className="underline">
          Create a preview account
        </Link>
      </p>
    </form>
  )
}

export function SignupPage() {
  useDocumentTitle("Create account")
  const navigate = useNavigate()
  const { signIn } = useAuth()
  const form = useForm<SignupValues>({
    resolver: zodResolver(signupSchema),
    defaultValues: { name: "", email: "", password: "", confirm: "" },
  })

  return (
    <form
      noValidate
      className="space-y-4"
      onSubmit={form.handleSubmit(async (values) => {
        try {
          const session = await authService.signup(values)
          signIn(session)
          toast.success("Preview account stored in this tab")
          navigate(paths.app)
        } catch (error) {
          form.setError("root", { message: errorText(error) })
        }
      })}
    >
      <div>
        <h1 className="font-display text-4xl">Create account</h1>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">Creates a session in this browser tab. No server account is created. The sample workspace stays shared.</p>
      </div>
      <Field label="Name" htmlFor="name" error={form.formState.errors.name?.message}>
        <Input id="name" autoComplete="name" {...form.register("name")} />
      </Field>
      <Field label="Email" htmlFor="signup-email" error={form.formState.errors.email?.message}>
        <Input id="signup-email" type="email" autoComplete="email" {...form.register("email")} />
      </Field>
      <Field label="Password" htmlFor="signup-password" error={form.formState.errors.password?.message} hint="At least 8 characters, with a letter and a number.">
        <Input id="signup-password" type="password" autoComplete="new-password" {...form.register("password")} />
      </Field>
      <Field label="Confirm password" htmlFor="confirm" error={form.formState.errors.confirm?.message}>
        <Input id="confirm" type="password" autoComplete="new-password" {...form.register("confirm")} />
      </Field>
      {form.formState.errors.root ? (
        <p role="alert" className="text-sm text-destructive">
          {form.formState.errors.root.message}
        </p>
      ) : null}
      <Button type="submit" className="w-full" disabled={form.formState.isSubmitting}>
        {form.formState.isSubmitting ? "Creating account" : "Create account"}
      </Button>
      <p className="text-sm">
        Already have a preview account?{" "}
        <Link to={paths.login} className="underline">
          Sign in
        </Link>
      </p>
    </form>
  )
}

export function ForgotPasswordPage() {
  useDocumentTitle("Forgot password")
  const [message, setMessage] = useState("")
  const form = useForm<ForgotValues>({ resolver: zodResolver(forgotSchema), defaultValues: { email: "" } })

  return (
    <form
      noValidate
      className="space-y-4"
      onSubmit={form.handleSubmit(async (values) => {
        try {
          const result = await authService.requestPasswordReset(values.email)
          setMessage(result.message)
        } catch (error) {
          form.setError("root", { message: errorText(error) })
        }
      })}
    >
      <div>
        <h1 className="font-display text-4xl">Forgot password</h1>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">We do not reveal whether an email exists, and we do not send mail.</p>
      </div>
      <Field label="Email" htmlFor="forgot-email" error={form.formState.errors.email?.message}>
        <Input id="forgot-email" type="email" autoComplete="email" {...form.register("email")} />
      </Field>
      {form.formState.errors.root ? (
        <p role="alert" className="text-sm text-destructive">
          {form.formState.errors.root.message}
        </p>
      ) : null}
      <Button type="submit" className="w-full" disabled={form.formState.isSubmitting}>
        {form.formState.isSubmitting ? "Checking" : "Continue"}
      </Button>
      {message ? (
        <div className="rounded-lg bg-muted px-3 py-3 text-sm leading-6" role="status">
          <p>{message}</p>
          <Link className="mt-2 inline-block underline" to={`${paths.reset}?token=preview-token`}>
            Open the sample reset screen
          </Link>
        </div>
      ) : null}
      <Link to={paths.login} className="text-sm underline">
        Back to sign in
      </Link>
    </form>
  )
}

export function ResetPasswordPage() {
  useDocumentTitle("Reset password")
  const [params] = useSearchParams()
  const token = params.get("token") ?? ""
  const [done, setDone] = useState("")
  const form = useForm<ResetValues>({
    resolver: zodResolver(resetSchema),
    defaultValues: { email: SAMPLE_ACCOUNT.email, token, password: "", confirm: "" },
  })

  useEffect(() => {
    form.setValue("token", token)
  }, [token, form])

  if (token.trim().length < 8) {
    return (
      <div className="space-y-3">
        <h1 className="font-display text-4xl">Reset password</h1>
        <p role="alert" className="text-sm text-destructive">
          This reset link is missing a token.
        </p>
        <Link to={paths.forgot} className="text-sm underline">
          Request the sample screen
        </Link>
      </div>
    )
  }

  return (
    <form
      noValidate
      className="space-y-4"
      onSubmit={form.handleSubmit(async (values) => {
        try {
          const result = await authService.resetPassword(values)
          setDone(result.message)
          toast.success("Password updated in this tab")
        } catch (error) {
          form.setError("root", { message: errorText(error) })
        }
      })}
    >
      <div>
        <h1 className="font-display text-4xl">Reset password</h1>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">Any token of 8 or more characters is accepted here. It is not checked with a server.</p>
      </div>
      <Field label="Account email" htmlFor="reset-email" error={form.formState.errors.email?.message}>
        <Input id="reset-email" type="email" autoComplete="email" {...form.register("email")} />
      </Field>
      <Field label="Reset token" htmlFor="token" error={form.formState.errors.token?.message}>
        <Input id="token" readOnly {...form.register("token")} />
      </Field>
      <Field label="New password" htmlFor="new-password" error={form.formState.errors.password?.message}>
        <Input id="new-password" type="password" autoComplete="new-password" {...form.register("password")} />
      </Field>
      <Field label="Confirm password" htmlFor="reset-confirm" error={form.formState.errors.confirm?.message}>
        <Input id="reset-confirm" type="password" autoComplete="new-password" {...form.register("confirm")} />
      </Field>
      {form.formState.errors.root ? (
        <p role="alert" className="text-sm text-destructive">
          {form.formState.errors.root.message}
        </p>
      ) : null}
      {done ? (
        <p role="status" className="text-sm">
          {done}{" "}
          <Link to={paths.login} className="underline">
            Sign in
          </Link>
        </p>
      ) : (
        <Button type="submit" className="w-full" disabled={form.formState.isSubmitting}>
          {form.formState.isSubmitting ? "Updating" : "Update password"}
        </Button>
      )}
    </form>
  )
}
