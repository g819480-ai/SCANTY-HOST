import AuthForm from "@/components/auth-form";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default function RegisterPage() {
  return (
    <AuthForm mode="register" />
  );
}
