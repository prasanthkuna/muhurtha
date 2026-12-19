import { redirect } from "next/navigation";

export default function GlossaryPage() {
  redirect("/you?glossary=1");
}
