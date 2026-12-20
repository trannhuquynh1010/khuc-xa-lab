import { redirect } from "next/navigation";

/** Each quick check is now listed on its own on the Công nghệ 8 page. */
export default function CheckList() {
  redirect("/cong-nghe-8");
}
