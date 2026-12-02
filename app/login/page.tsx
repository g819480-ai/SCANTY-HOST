import AuthForm from "@/components/auth-form";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default function LoginPage() {
  return (
    <AuthForm mode="login" />
  );
}
