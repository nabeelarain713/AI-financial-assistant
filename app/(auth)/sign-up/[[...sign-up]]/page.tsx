import { SignUp } from "@clerk/nextjs";

export default function SignUpPage() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-950">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <h1 className="text-3xl font-bold text-white">Finance Assistant</h1>
          <p className="text-slate-400 mt-2">Create your account to get started</p>
        </div>
        <SignUp />
      </div>
    </div>
  );
}
