"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, CarFront, Check, CheckCircle2, CircleAlert, Eye, EyeOff, UserRound } from "lucide-react";
import { api } from "@/lib/client-api";
import { saveSession } from "@/lib/client-session";
import { cn } from "@/lib/cn";
import { Spinner } from "@/components/ui";
import type { SafeUser } from "@/db/schema";

interface AuthPayload {
  user: SafeUser;
  session: { token: string; csrfToken: string };
}

function roleHome(role: SafeUser["role"]) {
  return role === "driver" ? "/driver" : role === "admin" ? "/admin" : "/book";
}

export function LoginForm() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    const res = await api<AuthPayload>("/api/auth/login", { method: "POST", body: { email, password } });
    if (res.error) {
      setError(res.error.message);
      setBusy(false);
      return;
    }
    saveSession(res.data!.session.token, res.data!.session.csrfToken);
    router.push(roleHome(res.data!.user.role));
    router.refresh();
  };

  return (
    <form onSubmit={submit} className="card w-full p-7 sm:p-9">
      <h2 className="font-display text-2xl font-semibold">Sign in</h2>
      <p className="mt-1.5 text-sm text-mist">Shared login for passengers, drivers and ops.</p>

      <label className="mt-7 block text-xs font-medium uppercase tracking-[0.16em] text-mist">
        Email
        <input className="field mt-2" type="email" required autoComplete="email" placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} />
      </label>
      <label className="mt-4 block text-xs font-medium uppercase tracking-[0.16em] text-mist">
        Password
        <input className="field mt-2" type="password" required minLength={8} autoComplete="current-password" placeholder="••••••••" value={password} onChange={(e) => setPassword(e.target.value)} />
      </label>

      {error && (
        <p className="mt-4 rounded-lg border border-rose-400/30 bg-rose-400/10 px-3.5 py-2.5 text-[13px] text-rose-200">
          {error}
        </p>
      )}

      <button type="submit" disabled={busy} className="btn-primary mt-7 w-full !py-3">
        {busy ? <Spinner /> : <ArrowRight className="size-4" />} {busy ? "Verifying…" : "Sign in"}
      </button>

      <p className="mt-5 text-center text-[13px] text-mist">
        New to FlightPool?{" "}
        <Link href="/register" className="font-medium text-flare hover:underline">Create an account</Link>
      </p>
      <p className="mt-4 text-center lg:hidden">
        <span className="font-mono text-[11px] text-mist">demo: aisha@flightpool.app / FlightPool@123</span>
      </p>
    </form>
  );
}

type RegisterField =
  | "name"
  | "email"
  | "phone"
  | "password"
  | "confirmPassword"
  | "vehicleModel"
  | "vehiclePlate"
  | "licenseNumber";

type RegisterValues = Record<RegisterField, string> & { seatCapacity: string };
type RegisterErrors = Partial<Record<RegisterField, string>>;

const INITIAL_REGISTER_VALUES: RegisterValues = {
  name: "",
  email: "",
  phone: "",
  password: "",
  confirmPassword: "",
  vehicleModel: "",
  vehiclePlate: "",
  licenseNumber: "",
  seatCapacity: "4",
};

function FieldError({ message }: { message?: string }) {
  if (!message) return null;
  return <span className="mt-1.5 flex items-center gap-1 text-[11px] normal-case tracking-normal text-rose-300"><CircleAlert className="size-3" /> {message}</span>;
}

export function RegisterForm() {
  const [role, setRole] = useState<"passenger" | "driver">("passenger");
  const [values, setValues] = useState<RegisterValues>(INITIAL_REGISTER_VALUES);
  const [fieldErrors, setFieldErrors] = useState<RegisterErrors>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [completed, setCompleted] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const update = (field: keyof RegisterValues, value: string) => {
    setValues((current) => ({ ...current, [field]: value }));
    setFieldErrors((current) => {
      if (!current[field as RegisterField]) return current;
      const next = { ...current };
      delete next[field as RegisterField];
      return next;
    });
    setError(null);
  };

  const validate = (): RegisterErrors => {
    const next: RegisterErrors = {};
    if (values.name.trim().length < 2) next.name = "Enter your full name (at least 2 characters).";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email.trim())) next.email = "Enter a valid email such as name@example.com.";
    if (values.phone.trim() && values.phone.trim().length < 7) next.phone = "Enter a valid phone number or leave this optional field blank.";
    if (values.password.length < 8) next.password = "Use at least 8 characters.";
    else if (!/[A-Za-z]/.test(values.password)) next.password = "Add at least one letter.";
    else if (!/[0-9]/.test(values.password)) next.password = "Add at least one number.";
    if (!values.confirmPassword) next.confirmPassword = "Re-enter your password.";
    else if (values.confirmPassword !== values.password) next.confirmPassword = "Passwords do not match.";

    if (role === "driver") {
      if (!values.vehicleModel.trim()) next.vehicleModel = "Vehicle model is required for drivers.";
      if (!values.vehiclePlate.trim()) next.vehiclePlate = "Plate number is required for drivers.";
      if (!values.licenseNumber.trim()) next.licenseNumber = "License number is required for drivers.";
    }
    return next;
  };

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (busy) return;

    const problems = validate();
    if (Object.keys(problems).length > 0) {
      setFieldErrors(problems);
      setError("Please complete the highlighted required fields before continuing.");
      const first = Object.keys(problems)[0];
      requestAnimationFrame(() => document.querySelector<HTMLElement>(`[name="${first}"]`)?.focus());
      return;
    }

    setBusy(true);
    setError(null);
    const payload: Record<string, unknown> = {
      role,
      name: values.name.trim(),
      email: values.email.trim(),
      password: values.password,
      phone: values.phone.trim() || undefined,
    };
    if (role === "driver") {
      payload.vehicleModel = values.vehicleModel.trim();
      payload.vehiclePlate = values.vehiclePlate.trim();
      payload.licenseNumber = values.licenseNumber.trim();
      payload.seatCapacity = Number(values.seatCapacity);
    }

    const res = await api<AuthPayload>("/api/auth/register", { method: "POST", body: payload });
    if (res.error) {
      setError(res.error.message);
      if (res.error.code === "EMAIL_TAKEN") setFieldErrors({ email: "This email is already registered. Use Sign in instead." });
      setBusy(false);
      return;
    }

    saveSession(res.data!.session.token, res.data!.session.csrfToken);
    setCompleted(true);
    setBusy(false);
    const destination = roleHome(res.data!.user.role);
    window.setTimeout(() => window.location.assign(destination), 700);
  };

  const passwordChecks = [
    { label: "8+ characters", pass: values.password.length >= 8 },
    { label: "one letter", pass: /[A-Za-z]/.test(values.password) },
    { label: "one number", pass: /[0-9]/.test(values.password) },
  ];

  if (completed) {
    return (
      <div className="card flex w-full flex-col items-center px-7 py-14 text-center sm:px-9" role="status" aria-live="polite">
        <span className="grid size-14 place-items-center rounded-2xl border border-mint/30 bg-mint/10 text-mint">
          <CheckCircle2 className="size-7" />
        </span>
        <h2 className="mt-5 font-display text-2xl font-semibold">Account created</h2>
        <p className="mt-2 text-sm text-mist">You&rsquo;re signed in. Opening your {role === "driver" ? "driver console" : "booking page"}…</p>
        <Spinner className="mt-6 text-flare" />
      </div>
    );
  }

  const inputClass = (field: RegisterField) => cn("field mt-2", fieldErrors[field] && "!border-rose-400/60 !shadow-[0_0_0_3px_rgba(251,113,133,0.1)]");

  return (
    <form onSubmit={submit} noValidate className="card w-full p-7 sm:p-9">
      <h2 className="font-display text-2xl font-semibold">Create your account</h2>
      <p className="mt-1.5 text-sm text-mist">
        Choose a role, then complete every field marked <span className="font-semibold text-flare">Required</span>.
      </p>

      <div className="mt-6 grid grid-cols-2 gap-2.5" role="radiogroup" aria-label="Account type">
        {(
          [
            { value: "passenger", label: "Passenger", sub: "Book pooled rides", icon: UserRound },
            { value: "driver", label: "Driver", sub: "Run pooled trips", icon: CarFront },
          ] as const
        ).map(({ value, label, sub, icon: Icon }) => (
          <button
            type="button"
            role="radio"
            aria-checked={role === value}
            key={value}
            onClick={() => { setRole(value); setError(null); }}
            className={cn(
              "rounded-xl border p-4 text-left transition-all",
              role === value ? "border-flare/50 bg-flare/10 shadow-[0_0_0_3px_rgba(255,181,69,0.12)]" : "border-line bg-panel/60 hover:border-[#2c405f]",
            )}
          >
            <Icon className={cn("size-5", role === value ? "text-flare" : "text-mist")} />
            <p className="mt-2.5 text-sm font-semibold">{label}</p>
            <p className="text-[11px] text-mist">{sub}</p>
          </button>
        ))}
      </div>

      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        <label className="block text-xs font-medium uppercase tracking-[0.16em] text-mist sm:col-span-2">
          <span className="flex items-center justify-between"><span>Full name</span><span className="text-[9px] text-flare">Required</span></span>
          <input name="name" className={inputClass("name")} autoComplete="name" placeholder="Aisha Verma" value={values.name} onChange={(e) => update("name", e.target.value)} aria-invalid={Boolean(fieldErrors.name)} />
          <FieldError message={fieldErrors.name} />
        </label>

        <label className="block text-xs font-medium uppercase tracking-[0.16em] text-mist">
          <span className="flex items-center justify-between"><span>Email</span><span className="text-[9px] text-flare">Required</span></span>
          <input name="email" className={inputClass("email")} type="email" autoComplete="email" placeholder="you@example.com" value={values.email} onChange={(e) => update("email", e.target.value)} aria-invalid={Boolean(fieldErrors.email)} />
          <FieldError message={fieldErrors.email} />
        </label>

        <label className="block text-xs font-medium uppercase tracking-[0.16em] text-mist">
          <span className="flex items-center justify-between"><span>Phone</span><span className="text-[9px] text-mist/70">Optional</span></span>
          <input name="phone" className={inputClass("phone")} type="tel" autoComplete="tel" placeholder="+91 98xxx xxxxx" value={values.phone} onChange={(e) => update("phone", e.target.value)} aria-invalid={Boolean(fieldErrors.phone)} />
          <FieldError message={fieldErrors.phone} />
        </label>

        <label className="block text-xs font-medium uppercase tracking-[0.16em] text-mist sm:col-span-2">
          <span className="flex items-center justify-between"><span>Password</span><span className="text-[9px] text-flare">Required</span></span>
          <span className="relative block">
            <input name="password" className={cn(inputClass("password"), "!pr-11")} type={showPassword ? "text" : "password"} autoComplete="new-password" placeholder="Create a strong password" value={values.password} onChange={(e) => update("password", e.target.value)} aria-invalid={Boolean(fieldErrors.password)} />
            <button type="button" onClick={() => setShowPassword((shown) => !shown)} className="absolute right-3 top-[1.05rem] text-mist hover:text-white" aria-label={showPassword ? "Hide password" : "Show password"}>
              {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
            </button>
          </span>
          <FieldError message={fieldErrors.password} />
          <span className="mt-2 flex flex-wrap gap-x-4 gap-y-1 normal-case tracking-normal">
            {passwordChecks.map((check) => (
              <span key={check.label} className={cn("inline-flex items-center gap-1 text-[10px]", check.pass ? "text-mint" : "text-mist")}>
                <Check className="size-3" /> {check.label}
              </span>
            ))}
          </span>
        </label>

        <label className="block text-xs font-medium uppercase tracking-[0.16em] text-mist sm:col-span-2">
          <span className="flex items-center justify-between"><span>Confirm password</span><span className="text-[9px] text-flare">Required</span></span>
          <input name="confirmPassword" className={inputClass("confirmPassword")} type="password" autoComplete="new-password" placeholder="Enter the same password again" value={values.confirmPassword} onChange={(e) => update("confirmPassword", e.target.value)} aria-invalid={Boolean(fieldErrors.confirmPassword)} />
          <FieldError message={fieldErrors.confirmPassword} />
        </label>

        {role === "driver" && (
          <>
            <label className="block text-xs font-medium uppercase tracking-[0.16em] text-mist">
              <span className="flex items-center justify-between"><span>Vehicle model</span><span className="text-[9px] text-flare">Required</span></span>
              <input name="vehicleModel" className={inputClass("vehicleModel")} placeholder="Toyota Innova Crysta" value={values.vehicleModel} onChange={(e) => update("vehicleModel", e.target.value)} aria-invalid={Boolean(fieldErrors.vehicleModel)} />
              <FieldError message={fieldErrors.vehicleModel} />
            </label>
            <label className="block text-xs font-medium uppercase tracking-[0.16em] text-mist">
              <span className="flex items-center justify-between"><span>Plate number</span><span className="text-[9px] text-flare">Required</span></span>
              <input name="vehiclePlate" className={cn(inputClass("vehiclePlate"), "uppercase")} placeholder="KA 05 MJ 4321" value={values.vehiclePlate} onChange={(e) => update("vehiclePlate", e.target.value)} aria-invalid={Boolean(fieldErrors.vehiclePlate)} />
              <FieldError message={fieldErrors.vehiclePlate} />
            </label>
            <label className="block text-xs font-medium uppercase tracking-[0.16em] text-mist">
              <span className="flex items-center justify-between"><span>License number</span><span className="text-[9px] text-flare">Required</span></span>
              <input name="licenseNumber" className={inputClass("licenseNumber")} placeholder="KA05-2021-0012345" value={values.licenseNumber} onChange={(e) => update("licenseNumber", e.target.value)} aria-invalid={Boolean(fieldErrors.licenseNumber)} />
              <FieldError message={fieldErrors.licenseNumber} />
            </label>
            <label className="block text-xs font-medium uppercase tracking-[0.16em] text-mist">
              Seat capacity
              <select name="seatCapacity" className="field mt-2" value={values.seatCapacity} onChange={(e) => update("seatCapacity", e.target.value)}>
                {[3, 4, 5, 6, 7].map((n) => <option key={n} value={n}>{n} seats</option>)}
              </select>
            </label>
          </>
        )}
      </div>

      {error && (
        <div role="alert" aria-live="assertive" className="mt-5 flex items-start gap-2.5 rounded-lg border border-rose-400/30 bg-rose-400/10 px-3.5 py-3 text-[13px] text-rose-200">
          <CircleAlert className="mt-0.5 size-4 shrink-0" />
          <span>{error}{error.includes("already exists") && <> <Link href="/login" className="font-semibold underline">Sign in here.</Link></>}</span>
        </div>
      )}

      <button type="submit" disabled={busy} className="btn-primary mt-6 w-full !py-3" aria-busy={busy}>
        {busy ? <Spinner /> : <ArrowRight className="size-4" />} {busy ? "Creating your account…" : `Create ${role} account`}
      </button>
      <p className="mt-2 text-center text-[11px] text-mist">After success, you&rsquo;ll be signed in and taken to {role === "driver" ? "the driver console" : "the booking page"}.</p>

      <p className="mt-5 text-center text-[13px] text-mist">
        Already registered?{" "}
        <Link href="/login" className="font-medium text-flare hover:underline">Sign in</Link>
      </p>
    </form>
  );
}
