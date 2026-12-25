import { redirect } from "next/navigation";

// Root → send logged-in users to dashboard; auth middleware handles the rest
export default function RootPage() {
  redirect("/dashboard");
}
